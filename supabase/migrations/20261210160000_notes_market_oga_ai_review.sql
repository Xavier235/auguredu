-- Notes Market: Oga AI review gate + ₦1,000 minimum withdrawal payout.
-- Sellers submit 'pending_review' notes; Oga AI (server-side, Gemini) reads the
-- full note and approves/rejects. Pending notes are invisible to everyone except
-- the seller (and service-role/admin server functions). AI checks quality +
-- policy only — it cannot prove authorship.
-- Idempotent — safe to run more than once in Supabase SQL Editor.
-- Until this runs, the app still works: rows default to 'approved' client-side
-- and review falls back gracefully.

alter table public.notes_market_listings
  add column if not exists review_status text not null default 'approved',
  add column if not exists review_note text,
  add column if not exists review_method text not null default 'oga_ai',
  add column if not exists ai_model text,
  add column if not exists reviewed_by uuid references auth.users(id) on delete set null,
  add column if not exists reviewed_at timestamptz,
  add column if not exists attachment_path text,
  add column if not exists attachment_name text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'notes_market_listings_review_status_check') then
    alter table public.notes_market_listings
      add constraint notes_market_listings_review_status_check
      check (review_status in ('approved', 'pending_review', 'rejected'));
  end if;
end $$;

create index if not exists notes_market_listings_review_idx
  on public.notes_market_listings (review_status, created_at desc);

update public.notes_market_listings
set review_status = 'approved'
where review_status is null or review_status not in ('approved', 'pending_review', 'rejected');

-- No seller self-approval: only the server (service_role / postgres) may move a
-- note to 'approved'. Client inserts/updates by sellers must stay pending_review
-- (or rejected). Demo/seed rows have seller_id null and are set by admin SQL.
create or replace function public.notes_market_guard_review()
returns trigger
language plpgsql
security definer
as $$
begin
  if current_setting('role', true) in ('service_role', 'postgres') then
    return NEW;
  end if;
  if NEW.review_status = 'approved' then
    if TG_OP = 'INSERT' then
      if NEW.seller_id is not null then
        raise exception 'Notes must be approved by Oga AI review, not at submission.';
      end if;
    elsif OLD.review_status is distinct from 'approved' then
      raise exception 'Notes must be approved by Oga AI review, not by edit.';
    end if;
  end if;
  return NEW;
end;
$$;

drop trigger if exists notes_market_guard_review_trg on public.notes_market_listings;
create trigger notes_market_guard_review_trg
  before insert or update of review_status on public.notes_market_listings
  for each row execute function public.notes_market_guard_review();

-- Every UPDATE to a live note goes back to pending_review so Oga AI re-reads it.
create or replace function public.notes_market_rereview_on_edit()
returns trigger
language plpgsql
security definer
as $$
begin
  if current_setting('role', true) in ('service_role', 'postgres') then
    return NEW;
  end if;
  if OLD.review_status = 'approved'
     and (NEW.content is distinct from OLD.content
       or NEW.title is distinct from OLD.title
       or NEW.description is distinct from OLD.description
       or NEW.price_naira is distinct from OLD.price_naira
       or NEW.attachment_path is distinct from OLD.attachment_path) then
    NEW.review_status := 'pending_review';
    NEW.review_note := null;
    NEW.reviewed_at := null;
  end if;
  return NEW;
end;
$$;

drop trigger if exists notes_market_rereview_on_edit_trg on public.notes_market_listings;
create trigger notes_market_rereview_on_edit_trg
  before update of content, title, description, price_naira, attachment_path on public.notes_market_listings
  for each row execute function public.notes_market_rereview_on_edit();

-- RLS: public reads approved only; sellers read/write their own pending notes.
drop policy if exists "listed notes are readable" on public.notes_market_listings;
drop policy if exists "guest read" on public.notes_market_listings;
drop policy if exists "owners manage own listings" on public.notes_market_listings;
drop policy if exists "lecturers verify" on public.notes_market_listings;

create policy "approved notes are public" on public.notes_market_listings
  for select to anon using (review_status = 'approved');
create policy "approved notes are public (signed in)" on public.notes_market_listings
  for select to authenticated using (review_status = 'approved');
create policy "sellers read own notes" on public.notes_market_listings
  for select to authenticated using (seller_id = auth.uid());
create policy "sellers submit own pending notes" on public.notes_market_listings
  for insert to authenticated
  with check (seller_id = auth.uid() and review_status = 'pending_review');
create policy "sellers edit own pending notes" on public.notes_market_listings
  for update to authenticated
  using (seller_id = auth.uid() and review_status in ('pending_review', 'rejected'))
  with check (seller_id = auth.uid() and review_status in ('pending_review', 'rejected'));

-- Private attachments bucket (AI + admin read via service role / signed URLs).
insert into storage.buckets (id, name, public)
values ('note-attachments', 'note-attachments', false)
on conflict (id) do nothing;

drop policy if exists "note attachments own upload" on storage.objects;
drop policy if exists "note attachments own read" on storage.objects;
create policy "note attachments own upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'note-attachments' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "note attachments own read" on storage.objects
  for select to authenticated
  using (bucket_id = 'note-attachments' and (storage.foldername(name))[1] = auth.uid()::text);

-- Minimum withdrawal payout ₦1,000 (fee 15% added on top, min ₦50, no cap).
-- Trigger only — legacy rows below ₦1,000 are untouched.
create or replace function public.withdrawal_min_payout()
returns trigger
language plpgsql
as $$
begin
  if NEW.payout_naira is not null and NEW.payout_naira > 0 and NEW.payout_naira < 1000 then
    raise exception 'Minimum withdrawal payout is ₦1000.';
  end if;
  return NEW;
end;
$$;

drop trigger if exists withdrawal_min_payout_trg on public.withdrawal_requests;
create trigger withdrawal_min_payout_trg
  before insert or update of payout_naira on public.withdrawal_requests
  for each row execute function public.withdrawal_min_payout();
