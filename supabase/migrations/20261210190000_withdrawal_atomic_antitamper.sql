-- Notes Market v50: atomic withdrawal deduction + anti-tamper hardening (server-first, fail-closed).
-- Run AFTER 20261210180000_withdraw_eligibility.sql (uses its eligibility rule inline, no dependency on helper).
-- Idempotent — safe to run more than once in Supabase SQL Editor.
-- Until this runs, the app falls back to its local deduction path; once run, withdrawals go through
-- public.request_withdrawal() which deducts atomically and recomputes every amount server-side.
-- Oga AI is content review only — it never proves authorship and is not a security guard.

-- ---- 1) Idempotency keys (withdraw + buy replay guard) ----
alter table public.withdrawal_requests add column if not exists idempotency_key text;
alter table public.notes_market_purchases add column if not exists idempotency_key text;
create unique index if not exists withdrawal_requests_idem_uidx
  on public.withdrawal_requests (user_id, idempotency_key) where idempotency_key is not null;
create unique index if not exists purchases_idem_uidx
  on public.notes_market_purchases (buyer_id, idempotency_key) where idempotency_key is not null;

-- ---- 2) Balance + amount constraints (negative balances impossible) ----
do $$ begin
  alter table public.user_wallets add constraint user_wallets_naira_nonneg check (naira_balance >= 0);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.user_wallets add constraint user_wallets_points_nonneg check (points_balance >= 0);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.user_wallets add constraint user_wallets_pending_nonneg check (pending_naira >= 0);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.withdrawal_requests add constraint withdrawal_amount_pos check (amount_naira > 0);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.withdrawal_requests add constraint withdrawal_fee_nonneg check (fee_naira >= 0);
exception when duplicate_object then null; end $$;

-- ---- 3) Audit log for blocked attempts (service/definer only — fail-closed) ----
create table if not exists public.wallet_audit_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  action text not null default '',
  reason text not null default '',
  details text,
  created_at timestamptz not null default now()
);
create index if not exists wallet_audit_log_user_idx on public.wallet_audit_log (user_id, created_at desc);
alter table public.wallet_audit_log enable row level security;
-- No policy for authenticated: only security-definer functions (and service role) can write/read this log.
revoke all on public.wallet_audit_log from public, anon, authenticated;
-- Owner/admin visibility: the founder account (CREATOR_EMAIL in src/lib/roles.ts) can read the audit log.
-- This locks the ACTION (withdraw/buy), not the account — the account stays usable for browsing/buying
-- with points unless the owner reviews the log and acts. No other authenticated user can read it.
drop policy if exists "owner reads wallet audit" on public.wallet_audit_log;
create policy "owner reads wallet audit" on public.wallet_audit_log
  for select to authenticated
  using ((auth.jwt() ->> 'email') = 'ayindeadebola9@gmail.com');

-- Owner-visible security alert record (one row per blocked attempt).
create table if not exists public.wallet_security_alerts (
  id uuid primary key default gen_random_uuid(),
  blocked_user_id uuid references auth.users(id) on delete set null,
  action text not null default '',
  reason text not null default '',
  details text,
  created_at timestamptz not null default now()
);
create index if not exists wallet_security_alerts_created_idx on public.wallet_security_alerts (created_at desc);
alter table public.wallet_security_alerts enable row level security;
revoke all on public.wallet_security_alerts from public, anon, authenticated;
drop policy if exists "owner reads security alerts" on public.wallet_security_alerts;
create policy "owner reads security alerts" on public.wallet_security_alerts
  for select to authenticated
  using ((auth.jwt() ->> 'email') = 'ayindeadebola9@gmail.com');

create or replace function public.log_wallet_block(p_user_id uuid, p_action text, p_reason text, p_details text)
returns void language plpgsql security definer set search_path = public as $$
declare v_owner uuid;
begin
  insert into public.wallet_audit_log (user_id, action, reason, details)
  values (p_user_id, p_action, p_reason, p_details);
  -- Owner alerting: record + notification, wrapped so an alert failure can never unblock the action.
  begin
    insert into public.wallet_security_alerts (blocked_user_id, action, reason, details)
    values (p_user_id, p_action, p_reason, p_details);
    select id into v_owner from auth.users where lower(email) = 'ayindeadebola9@gmail.com' limit 1;
    if v_owner is not null then
      insert into public.notifications (user_id, kind, title, body, href)
      values (v_owner, 'security',
        'Security alert — blocked ' || coalesce(p_action, 'wallet action'),
        'Blocked ' || coalesce(p_action, '') || ' for user ' || coalesce(p_user_id::text, 'unknown') ||
        '. Reason: ' || coalesce(p_reason, '') || coalesce(' — ' || p_details, '') ||
        '. Action was auto-blocked (fail closed); no owner reply needed to keep it blocked.',
        '/notes-market');
    end if;
  exception when others then
    null; -- alerting must never weaken the block
  end;
end; $$;
revoke all on function public.log_wallet_block(uuid, text, text, text) from public, anon;
grant execute on function public.log_wallet_block(uuid, text, text, text) to authenticated;

-- ---- 4) Atomic withdrawal: server recomputes fee, locks wallet row, deducts once ----
-- Client sends ONLY payout + bank details (+ optional idempotency key). Fee, gross, speed and
-- eligibility are all recomputed here from ledger rows — client amounts are never trusted.
create or replace function public.request_withdrawal(
  p_user_id uuid, p_payout_naira int, p_bank_name text, p_account_number text, p_account_name text,
  p_idempotency_key text default null
)
returns table (id uuid, amount_naira int, fee_naira int, payout_naira int, status text, speed text, new_balance int)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_wallet record;
  v_fee int;
  v_gross int;
  v_speed text;
  v_id uuid;
  v_recent int;
  v_exist_id uuid; v_exist_gross int; v_exist_fee int; v_exist_payout int;
  v_exist_status text; v_exist_speed text; v_bal int;
begin
  -- Caller must be the owner (service role passes auth.uid() = null and is allowed through).
  if auth.uid() is not null and auth.uid() <> p_user_id then
    perform public.log_wallet_block(p_user_id, 'withdraw', 'auth_mismatch', 'auth.uid() <> p_user_id');
    raise exception 'Blocked: withdrawal does not belong to your account.';
  end if;

  -- Idempotent replay: same key returns the existing request, no second deduction.
  if p_idempotency_key is not null and p_idempotency_key <> '' then
    select w.id, w.amount_naira, w.fee_naira, w.payout_naira, w.status, w.speed
      into v_exist_id, v_exist_gross, v_exist_fee, v_exist_payout, v_exist_status, v_exist_speed
    from public.withdrawal_requests w
    where w.user_id = p_user_id and w.idempotency_key = p_idempotency_key;
    if found then
      select uw.naira_balance into v_bal from public.user_wallets uw where uw.user_id = p_user_id;
      return query select v_exist_id, v_exist_gross, v_exist_fee, v_exist_payout, v_exist_status, v_exist_speed, coalesce(v_bal, 0);
      return;
    end if;
  end if;

  -- Rate guard: max 5 withdrawal attempts per user per 5 minutes.
  select count(*) into v_recent from public.withdrawal_requests
   where user_id = p_user_id and created_at > now() - interval '5 minutes';
  if v_recent >= 5 then
    perform public.log_wallet_block(p_user_id, 'withdraw', 'rate_limited', v_recent::text || ' attempts in 5 minutes');
    raise exception 'Blocked: too many withdrawal attempts — try again shortly.';
  end if;

  -- Lock the wallet row: concurrent requests serialize here, so the same balance cannot be spent twice.
  select * into v_wallet from public.user_wallets where user_id = p_user_id for update;
  if not found then
    perform public.log_wallet_block(p_user_id, 'withdraw', 'no_wallet', '');
    raise exception 'Blocked: wallet not found.';
  end if;

  -- Eligibility recomputed from ledger (same rule as v49): lecturer-active OR any qualifying purchase.
  if not (
    exists (select 1 from public.profiles where id = p_user_id and subscription_tier = 'lecturer'
            and (subscription_expires_at is null or subscription_expires_at > now()))
    or exists (select 1 from public.notes_market_purchases where buyer_id = p_user_id and amount_naira > 0
               and status in ('paid','approved','settled'))
    or exists (select 1 from public.wallet_transactions where user_id = p_user_id and kind = 'points_purchase' and amount_points > 0)
    or exists (select 1 from public.wallet_transactions where user_id = p_user_id and kind = 'points_spend' and amount_points < 0)
  ) then
    perform public.log_wallet_block(p_user_id, 'withdraw', 'locked_not_eligible', 'no prior purchase and not lecturer-active');
    raise exception 'Withdrawals are locked — buy a note to unlock withdrawals.';
  end if;

  -- Server-side amount validation + fee recompute (never trust client fee/gross).
  if p_payout_naira is null or p_payout_naira < 1000 then
    perform public.log_wallet_block(p_user_id, 'withdraw', 'below_min_payout', coalesce(p_payout_naira::text, 'null'));
    raise exception 'Blocked: minimum withdrawal is ₦1,000 payout.';
  end if;
  if p_account_number is null or p_account_number !~ '^[0-9]{10}$' then
    perform public.log_wallet_block(p_user_id, 'withdraw', 'bad_account_number', coalesce(p_account_number, 'null'));
    raise exception 'Blocked: enter a 10-digit account number.';
  end if;
  if coalesce(trim(p_bank_name), '') = '' or coalesce(trim(p_account_name), '') = '' then
    perform public.log_wallet_block(p_user_id, 'withdraw', 'missing_bank_details', '');
    raise exception 'Blocked: enter bank name and account name.';
  end if;

  v_fee := greatest(50, round(p_payout_naira * 0.15)::int);
  v_gross := p_payout_naira + v_fee;

  if v_gross > v_wallet.naira_balance then
    perform public.log_wallet_block(p_user_id, 'withdraw', 'insufficient_available',
      'available=' || v_wallet.naira_balance || ' gross=' || v_gross);
    raise exception 'Blocked: amount is more than your Available balance. Need ₦% to deduct (payout ₦% + fee ₦%), you have ₦%. Locked money cannot be re-spent.', v_gross, p_payout_naira, v_fee, v_wallet.naira_balance;
  end if;

  if exists (select 1 from public.profiles where id = p_user_id and subscription_tier = 'lecturer'
             and (subscription_expires_at is null or subscription_expires_at > now())) then
    v_speed := 'instant';
  else
    v_speed := 'processing';
  end if;

  -- Atomic deduction: wallet + withdrawal row + ledger entry, all in this one transaction.
  update public.user_wallets set
    naira_balance = naira_balance - v_gross,
    bank_name = trim(p_bank_name), bank_account_number = p_account_number, bank_account_name = trim(p_account_name),
    updated_at = now()
  where user_id = p_user_id;

  insert into public.withdrawal_requests
    (user_id, amount_naira, fee_naira, payout_naira, bank_name, account_number, account_name, status, speed, idempotency_key)
  values
    (p_user_id, v_gross, v_fee, p_payout_naira, trim(p_bank_name), p_account_number, trim(p_account_name), 'Requested', v_speed,
     nullif(trim(coalesce(p_idempotency_key, '')), ''))
  returning id into v_id;

  insert into public.wallet_transactions (user_id, kind, amount_naira, amount_points, reference)
  values (p_user_id, 'withdrawal', -v_gross, 0,
    'Withdrawal requested — payout ' || p_payout_naira || ', fee ' || v_fee || ', total deducted ' || v_gross || ' (locked at request)');

  select uw.naira_balance into v_bal from public.user_wallets uw where uw.user_id = p_user_id;
  return query select v_id, v_gross, v_fee, p_payout_naira, 'Requested'::text, v_speed, coalesce(v_bal, 0);
end; $$;
revoke all on function public.request_withdrawal(uuid, int, text, text, text, text) from public, anon;
grant execute on function public.request_withdrawal(uuid, int, text, text, text, text) to authenticated;

-- ---- 5) Amount-tamper guard on direct inserts/updates ----
-- INSERT: if fee/payout columns are set, they must match the server formula exactly.
-- UPDATE: amount fields are immutable after creation (only status/bank edits by admin flow pass).
create or replace function public.guard_withdrawal_amounts()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_expected_fee int;
begin
  if TG_OP = 'UPDATE' then
    if NEW.amount_naira is distinct from OLD.amount_naira
       or NEW.fee_naira is distinct from OLD.fee_naira
       or NEW.payout_naira is distinct from OLD.payout_naira
       or NEW.user_id is distinct from OLD.user_id then
      perform public.log_wallet_block(NEW.user_id, 'withdraw_update', 'amount_tamper', 'amount fields changed after insert');
      raise exception 'Blocked: withdrawal amounts cannot be changed after the request.';
    end if;
    return NEW;
  end if;
  -- INSERT
  if NEW.payout_naira is not null and NEW.payout_naira > 0 then
    if NEW.payout_naira < 1000 then
      perform public.log_wallet_block(NEW.user_id, 'withdraw_insert', 'below_min_payout', NEW.payout_naira::text);
      raise exception 'Blocked: minimum withdrawal is ₦1,000 payout.';
    end if;
    v_expected_fee := greatest(50, round(NEW.payout_naira * 0.15)::int);
    if NEW.fee_naira <> v_expected_fee or NEW.amount_naira <> NEW.payout_naira + NEW.fee_naira then
      perform public.log_wallet_block(NEW.user_id, 'withdraw_insert', 'amount_tamper',
        'payout=' || NEW.payout_naira || ' fee=' || NEW.fee_naira || ' amount=' || NEW.amount_naira);
      raise exception 'Blocked: withdrawal amounts failed server check (payout + fee must equal deducted, fee 15%% min ₦50).';
    end if;
  end if;
  return NEW;
end; $$;
drop trigger if exists withdrawal_amount_guard on public.withdrawal_requests;
create trigger withdrawal_amount_guard before insert or update on public.withdrawal_requests
  for each row execute function public.guard_withdrawal_amounts();

-- ---- 6) Purchase replay guard: same idempotency key cannot create a second purchase ----
create or replace function public.guard_purchase_replay()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if NEW.idempotency_key is not null and NEW.idempotency_key <> '' and exists (
    select 1 from public.notes_market_purchases
    where buyer_id = NEW.buyer_id and idempotency_key = NEW.idempotency_key
      and (NEW.id is null or id is distinct from NEW.id)
  ) then
    perform public.log_wallet_block(NEW.buyer_id, 'purchase', 'duplicate_replay', NEW.idempotency_key);
    raise exception 'Blocked: duplicate purchase replay.';
  end if;
  if NEW.amount_naira < 0 then
    perform public.log_wallet_block(NEW.buyer_id, 'purchase', 'negative_amount', NEW.amount_naira::text);
    raise exception 'Blocked: purchase amount cannot be negative.';
  end if;
  -- Rapid-buy throttle: max 10 purchases per buyer per minute (locks the action, not the account).
  if (select count(*) from public.notes_market_purchases
      where buyer_id = NEW.buyer_id and created_at > now() - interval '1 minute') >= 10 then
    perform public.log_wallet_block(NEW.buyer_id, 'purchase', 'rapid_buys', '>=10 purchases in 1 minute');
    raise exception 'Blocked: too many purchases in a short time — try again shortly.';
  end if;
  return NEW;
end; $$;
drop trigger if exists purchase_replay_guard on public.notes_market_purchases;
create trigger purchase_replay_guard before insert on public.notes_market_purchases
  for each row execute function public.guard_purchase_replay();

-- RLS stays on everywhere (unchanged). Service key stays server-only (never VITE_).
-- Paystack webhook signature verification already lives in src/routes/api/paystack/webhook.ts (HMAC-SHA512).
