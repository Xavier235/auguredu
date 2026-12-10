-- Notes Market v49: withdrawal eligibility gate (Basic vs Premium).
-- withdrawal_eligible = (tier is Premium/Lecturer active) OR (has ever bought a note OR bought a points pack).
-- Paid subscription alone (Basic/pro) does NOT by itself unlock. Premium/Lecturer (lecturer) unlocks immediately.
-- Speed: Premium/Lecturer = 'instant', unlocked Basic/Free = 'processing' (bank settlement — no instant promise).
-- Idempotent — safe to run more than once in Supabase SQL Editor.
-- Until this runs, the app enforces the same rule in code (server trigger below enforces it in DB once live).

-- ---- 1) Wallet flags ----
alter table public.user_wallets add column if not exists withdrawal_eligible boolean not null default false;
alter table public.user_wallets add column if not exists has_prior_purchase boolean not null default false;
alter table public.user_wallets add column if not exists withdrawal_speed text not null default 'processing';
do $$ begin
  alter table public.user_wallets add constraint user_wallets_speed_check check (withdrawal_speed in ('instant','processing'));
exception when duplicate_object then null; end $$;

-- ---- 2) Withdrawal speed ----
alter table public.withdrawal_requests add column if not exists speed text not null default 'processing';
do $$ begin
  alter table public.withdrawal_requests add constraint withdrawal_speed_check check (speed in ('instant','processing'));
exception when duplicate_object then null; end $$;

-- ---- 3) Eligibility helper ----
create or replace function public.is_withdrawal_eligible(p_user_id uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  v_tier text;
  v_exp timestamptz;
begin
  if p_user_id is null then return false; end if;
  select subscription_tier, subscription_expires_at into v_tier, v_exp
    from public.profiles where id = p_user_id;
  if v_tier = 'lecturer' and (v_exp is null or v_exp > now()) then
    return true;
  end if;
  -- Bought a note (cash or points) ever
  if exists (select 1 from public.notes_market_purchases
             where buyer_id = p_user_id and amount_naira > 0
               and status in ('paid','approved','settled')) then
    return true;
  end if;
  -- Bought a points pack ever
  if exists (select 1 from public.wallet_transactions
             where user_id = p_user_id and kind = 'points_purchase' and amount_points > 0) then
    return true;
  end if;
  -- Bought a note with points (fallback if purchases row missing)
  if exists (select 1 from public.wallet_transactions
             where user_id = p_user_id and kind = 'points_spend' and amount_points < 0) then
    return true;
  end if;
  return false;
end; $$;

-- ---- 4) Guard withdrawal inserts (prevent bypassing UI) ----
create or replace function public.guard_withdrawal_eligibility()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.is_withdrawal_eligible(NEW.user_id) then
    raise exception 'Withdrawals are locked — buy a note to unlock withdrawals.';
  end if;
  -- Speed: Premium/Lecturer instant, unlocked Basic/Free processing
  if exists (select 1 from public.profiles
             where id = NEW.user_id and subscription_tier = 'lecturer'
               and (subscription_expires_at is null or subscription_expires_at > now())) then
    NEW.speed := 'instant';
  else
    NEW.speed := 'processing';
  end if;
  return NEW;
end; $$;

drop trigger if exists withdrawal_eligibility_guard on public.withdrawal_requests;
create trigger withdrawal_eligibility_guard
  before insert on public.withdrawal_requests
  for each row execute function public.guard_withdrawal_eligibility();

-- ---- 5) Sync wallet flags when a qualifying purchase lands ----
create or replace function public.sync_withdrawal_flags(p_user_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_has boolean;
  v_elig boolean;
  v_speed text;
begin
  if p_user_id is null then return; end if;
  v_has := exists (select 1 from public.notes_market_purchases
                   where buyer_id = p_user_id and amount_naira > 0
                     and status in ('paid','approved','settled'))
        or exists (select 1 from public.wallet_transactions
                   where user_id = p_user_id and kind = 'points_purchase' and amount_points > 0)
        or exists (select 1 from public.wallet_transactions
                   where user_id = p_user_id and kind = 'points_spend' and amount_points < 0);
  v_elig := public.is_withdrawal_eligible(p_user_id);
  if exists (select 1 from public.profiles
             where id = p_user_id and subscription_tier = 'lecturer'
               and (subscription_expires_at is null or subscription_expires_at > now())) then
    v_speed := 'instant';
  else
    v_speed := 'processing';
  end if;
  insert into public.user_wallets (user_id, withdrawal_eligible, has_prior_purchase, withdrawal_speed)
  values (p_user_id, v_elig, v_has, v_speed)
  on conflict (user_id) do update set
    withdrawal_eligible = excluded.withdrawal_eligible,
    has_prior_purchase = excluded.has_prior_purchase,
    withdrawal_speed = excluded.withdrawal_speed,
    updated_at = now();
end; $$;

create or replace function public.tg_sync_flags_on_purchase()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.sync_withdrawal_flags(NEW.buyer_id);
  return NEW;
end; $$;
drop trigger if exists sync_flags_on_purchase on public.notes_market_purchases;
create trigger sync_flags_on_purchase after insert on public.notes_market_purchases
  for each row execute function public.tg_sync_flags_on_purchase();

create or replace function public.tg_sync_flags_on_wallet_tx()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if NEW.kind in ('points_purchase','points_spend') then
    perform public.sync_withdrawal_flags(NEW.user_id);
  end if;
  return NEW;
end; $$;
drop trigger if exists sync_flags_on_wallet_tx on public.wallet_transactions;
create trigger sync_flags_on_wallet_tx after insert on public.wallet_transactions
  for each row execute function public.tg_sync_flags_on_wallet_tx();

-- ---- 6) Backfill existing users ----
do $$
declare r record;
begin
  for r in select id from public.profiles loop
    perform public.sync_withdrawal_flags(r.id);
  end loop;
end $$;

-- Lecturer users with no wallet row yet get flags synced above via sync function; wallet insert keeps balances untouched.

-- v49 notes: duplicate-note fingerprints (literally identical title+content
-- or same attached file is blocked on the market). Existing rows keep NULL
-- (distinct), so seeded/demo rows are unaffected.
alter table public.notes_market_listings
  add column if not exists content_hash text,
  add column if not exists file_hash text;
