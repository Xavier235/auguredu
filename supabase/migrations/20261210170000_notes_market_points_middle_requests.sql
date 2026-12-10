-- Notes Market v48: points middle ground + high-price quality gate (app-side) + campus note requests.
-- Idempotent — safe to run more than once in Supabase SQL Editor.
-- Until this runs, the app still works: requests fall back to device-local storage,
-- points grants stay in app logic (Basic 1,500 / Premium-Lecturer 2,500).

-- ---- 1) Note requests ----
create table if not exists public.note_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users(id) on delete cascade,
  requester_name text,
  title text not null,
  subject text not null default 'General',
  course_code text,
  exam_board text not null default 'university',
  department text,
  details text,
  status text not null default 'open',
  fulfilled_listing_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.note_requests enable row level security;

drop policy if exists "requests readable" on public.note_requests;
drop policy if exists "own requests" on public.note_requests;
drop policy if exists "requests insert own" on public.note_requests;
create policy "requests readable" on public.note_requests
  for select to authenticated using (true);
create policy "own requests" on public.note_requests
  for update to authenticated using (requester_id = auth.uid()) with check (requester_id = auth.uid());
create policy "requests insert own" on public.note_requests
  for insert to authenticated with check (requester_id = auth.uid());
grant select, insert, update on public.note_requests to authenticated;

create index if not exists note_requests_open_idx on public.note_requests (status, created_at desc);
create index if not exists note_requests_title_idx on public.note_requests (lower(title)) where status = 'open';

-- ---- 2) Dismissals: "Got it" — that seller is never notified about that request again ----
create table if not exists public.note_request_dismissals (
  request_id uuid not null references public.note_requests(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  dismissed_at timestamptz not null default now(),
  primary key (request_id, user_id)
);
alter table public.note_request_dismissals enable row level security;
drop policy if exists "own dismissals" on public.note_request_dismissals;
create policy "own dismissals" on public.note_request_dismissals
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, delete on public.note_request_dismissals to authenticated;

-- ---- 3) Responses: "I have it" ----
create table if not exists public.note_request_responses (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.note_requests(id) on delete cascade,
  seller_id uuid not null references auth.users(id) on delete cascade,
  listing_id uuid,
  created_at timestamptz not null default now()
);
alter table public.note_request_responses enable row level security;
drop policy if exists "seller responses" on public.note_request_responses;
drop policy if exists "requester reads responses" on public.note_request_responses;
create policy "seller responses" on public.note_request_responses
  for insert to authenticated with check (seller_id = auth.uid());
create policy "requester reads responses" on public.note_request_responses
  for select to authenticated using (
    seller_id = auth.uid()
    or exists (select 1 from public.note_requests r where r.id = request_id and r.requester_id = auth.uid())
  );
grant select, insert on public.note_request_responses to authenticated;

-- ---- 4) Broadcast: every new request notifies all Campus users (except requester and dismissers) ----
create or replace function public.notify_note_request()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.notifications (user_id, kind, title, body, href)
  select p.id, 'note_request',
    'Campus user is looking for: ' || NEW.title,
    coalesce(NEW.requester_name, 'Campus user') || ' needs ' || NEW.title || ' (' || NEW.subject || '). If you have these notes, open the Notes Marketplace and add it — the requester gets notified when Oga AI approves it.',
    '/campus'
  from public.profiles p
  where p.id <> NEW.requester_id
    and not exists (select 1 from public.note_request_dismissals d where d.request_id = NEW.id and d.user_id = p.id)
  limit 500;
  return NEW;
end; $$;
drop trigger if exists note_requests_broadcast on public.note_requests;
create trigger note_requests_broadcast after insert on public.note_requests
  for each row execute function public.notify_note_request();

-- ---- 5) Fulfill: when a matching note goes approved, close the request + notify requester ----
create or replace function public.fulfill_note_request()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_req record;
begin
  if NEW.review_status <> 'approved' then return NEW; end if;
  if TG_OP = 'UPDATE' and OLD.review_status = 'approved' then return NEW; end if;
  for v_req in
    select id, requester_id, title from public.note_requests
    where status = 'open' and lower(title) = lower(NEW.title)
  loop
    update public.note_requests set status = 'fulfilled', fulfilled_listing_id = NEW.id, updated_at = now() where id = v_req.id;
    insert into public.notifications (user_id, kind, title, body, href)
    values (v_req.requester_id, 'note_request', 'Your requested note is live: ' || NEW.title,
      'Someone on Campus added it and Oga AI approved it. Find it in the Notes Marketplace.',
      '/notes-market');
    update public.note_request_responses set listing_id = NEW.id where request_id = v_req.id and listing_id is null;
  end loop;
  -- also link sellers who tapped "I have it" against this listing if response title matches
  return NEW;
end; $$;
drop trigger if exists notes_market_fulfill_request on public.notes_market_listings;
create trigger notes_market_fulfill_request after insert or update of review_status on public.notes_market_listings
  for each row execute function public.fulfill_note_request();

-- ---- 6) Monthly points grant (middle ground) ----
-- Free 300/mo, Basic (pro) 1,500/mo, Premium/Lecturer 2,500/mo. Idempotent per month via notes grants ledger on wallet_transactions.
create or replace function public.grant_monthly_points()
returns void language plpgsql security definer set search_path = public as $$
declare
  v_month text := to_char(current_date, 'YYYY-MM');
  r record;
  v_grant int;
begin
  for r in select id, subscription_tier from public.profiles loop
    v_grant := case
      when r.subscription_tier = 'free' or r.subscription_tier is null then 300
      when r.subscription_tier ilike '%lecturer%' then 2500
      when r.subscription_tier ilike '%pro%' then 1500
      else 300 end;
    if not exists (select 1 from public.wallet_transactions
      where user_id = r.id and kind = 'points_grant' and reference = 'grant ' || v_month) then
      insert into public.user_wallets (user_id, points_balance) values (r.id, v_grant)
        on conflict (user_id) do update set points_balance = public.user_wallets.points_balance + excluded.points_balance, updated_at = now();
      insert into public.wallet_transactions (user_id, kind, amount_naira, amount_points, reference)
      values (r.id, 'points_grant', 0, v_grant, 'grant ' || v_month);
    end if;
  end loop;
end; $$;
