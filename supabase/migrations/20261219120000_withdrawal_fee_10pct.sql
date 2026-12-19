-- Withdrawal fee 15% -> 10% (19 Dec 2026, Debola-decided).
-- ONLY the fee rate and its message text change: the two latest function bodies below are copied
-- verbatim from 20261218130000 (guard_withdrawal_amounts) and 20261218150000 (request_withdrawal)
-- except 0.15 -> 0.10 and 'fee 15% min' -> 'fee 10% min'. Minimum fee stays greatest(50, ...),
-- minimum payout stays 1000, and every other rule is preserved exactly: eligibility recompute,
-- wallet-row lock, rate guard, idempotent replay, unique_violation duplicate handling,
-- insert-first + RETURNING check, atomic deduction, audit logging, grants. Historical migrations
-- are not edited; this new migration supersedes those two function definitions only.

-- ---- 1) guard_withdrawal_amounts: fee expectation 10% (body verbatim from 20261218130000 except rate) ----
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
      return OLD;
    end if;
    return NEW;
  end if;
  -- INSERT
  if NEW.payout_naira is not null and NEW.payout_naira > 0 then
    if NEW.payout_naira < 1000 then
      perform public.log_wallet_block(NEW.user_id, 'withdraw_insert', 'below_min_payout', NEW.payout_naira::text);
      return null;
    end if;
    v_expected_fee := greatest(50, round(NEW.payout_naira * 0.10)::int);
    if NEW.fee_naira <> v_expected_fee or NEW.amount_naira <> NEW.payout_naira + NEW.fee_naira then
      perform public.log_wallet_block(NEW.user_id, 'withdraw_insert', 'amount_tamper',
        'payout=' || NEW.payout_naira || ' fee=' || NEW.fee_naira || ' amount=' || NEW.amount_naira);
      return null;
    end if;
  end if;
  return NEW;
end; $$;

-- ---- 2) request_withdrawal: fee recompute 10% (body verbatim from 20261218150000 except rate/message) ----
create or replace function public.request_withdrawal(
  p_user_id uuid, p_payout_naira int, p_bank_name text, p_account_number text, p_account_name text,
  p_idempotency_key text default null
)
returns table (id uuid, amount_naira int, fee_naira int, payout_naira int, status text, speed text, new_balance int, blocked_message text)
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
    return query select null::uuid, 0, 0, coalesce(p_payout_naira, 0), 'Blocked'::text, 'Blocked'::text, 0,
      'Blocked: withdrawal does not belong to your account.'::text;
    return;
  end if;

  -- Idempotent replay: same key returns the existing request, no second deduction.
  if p_idempotency_key is not null and p_idempotency_key <> '' then
    select w.id, w.amount_naira, w.fee_naira, w.payout_naira, w.status, w.speed
      into v_exist_id, v_exist_gross, v_exist_fee, v_exist_payout, v_exist_status, v_exist_speed
    from public.withdrawal_requests w
    where w.user_id = p_user_id and w.idempotency_key = p_idempotency_key;
    if found then
      select uw.naira_balance into v_bal from public.user_wallets uw where uw.user_id = p_user_id;
      return query select v_exist_id, v_exist_gross, v_exist_fee, v_exist_payout, v_exist_status, v_exist_speed, coalesce(v_bal, 0), null::text;
      return;
    end if;
  end if;

  -- Rate guard: max 5 withdrawal attempts per user per 5 minutes.
  select count(*) into v_recent from public.withdrawal_requests
   where user_id = p_user_id and created_at > now() - interval '5 minutes';
  if v_recent >= 5 then
    perform public.log_wallet_block(p_user_id, 'withdraw', 'rate_limited', v_recent::text || ' attempts in 5 minutes');
    select uw.naira_balance into v_bal from public.user_wallets uw where uw.user_id = p_user_id;
    return query select null::uuid, 0, 0, coalesce(p_payout_naira, 0), 'Blocked'::text, 'Blocked'::text, coalesce(v_bal, 0),
      'Blocked: too many withdrawal attempts — try again shortly.'::text;
    return;
  end if;

  -- Lock the wallet row: concurrent requests serialize here, so the same balance cannot be spent twice.
  select * into v_wallet from public.user_wallets where user_id = p_user_id for update;
  if not found then
    perform public.log_wallet_block(p_user_id, 'withdraw', 'no_wallet', '');
    return query select null::uuid, 0, 0, coalesce(p_payout_naira, 0), 'Blocked'::text, 'Blocked'::text, 0,
      'Blocked: wallet not found.'::text;
    return;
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
    return query select null::uuid, 0, 0, coalesce(p_payout_naira, 0), 'Blocked'::text, 'Blocked'::text, v_wallet.naira_balance,
      'Withdrawals are locked — buy a note to unlock withdrawals.'::text;
    return;
  end if;

  -- Server-side amount validation + fee recompute (never trust client fee/gross).
  if p_payout_naira is null or p_payout_naira < 1000 then
    perform public.log_wallet_block(p_user_id, 'withdraw', 'below_min_payout', coalesce(p_payout_naira::text, 'null'));
    return query select null::uuid, 0, 0, coalesce(p_payout_naira, 0), 'Blocked'::text, 'Blocked'::text, v_wallet.naira_balance,
      'Blocked: minimum withdrawal is ₦1,000 payout.'::text;
    return;
  end if;
  if p_account_number is null or p_account_number !~ '^[0-9]{10}$' then
    perform public.log_wallet_block(p_user_id, 'withdraw', 'bad_account_number', coalesce(p_account_number, 'null'));
    return query select null::uuid, 0, 0, coalesce(p_payout_naira, 0), 'Blocked'::text, 'Blocked'::text, v_wallet.naira_balance,
      'Blocked: enter a 10-digit account number.'::text;
    return;
  end if;
  if coalesce(trim(p_bank_name), '') = '' or coalesce(trim(p_account_name), '') = '' then
    perform public.log_wallet_block(p_user_id, 'withdraw', 'missing_bank_details', '');
    return query select null::uuid, 0, 0, coalesce(p_payout_naira, 0), 'Blocked'::text, 'Blocked'::text, v_wallet.naira_balance,
      'Blocked: enter bank name and account name.'::text;
    return;
  end if;

  v_fee := greatest(50, round(p_payout_naira * 0.10)::int);
  v_gross := p_payout_naira + v_fee;

  if v_gross > v_wallet.naira_balance then
    perform public.log_wallet_block(p_user_id, 'withdraw', 'insufficient_available',
      'available=' || v_wallet.naira_balance || ' gross=' || v_gross);
    return query select null::uuid, 0, 0, coalesce(p_payout_naira, 0), 'Blocked'::text, 'Blocked'::text, v_wallet.naira_balance,
      format('Blocked: amount is more than your Available balance. Need ₦%s to deduct (payout ₦%s + fee ₦%s), you have ₦%s. Locked money cannot be re-spent.',
        v_gross, p_payout_naira, v_fee, v_wallet.naira_balance)::text;
    return;
  end if;

  if exists (select 1 from public.profiles where id = p_user_id and subscription_tier = 'lecturer'
             and (subscription_expires_at is null or subscription_expires_at > now())) then
    v_speed := 'instant';
  else
    v_speed := 'processing';
  end if;

  -- Atomic deduction: wallet + withdrawal row + ledger entry, all in this one transaction.
  -- Row inserted FIRST (same transaction): if guard_withdrawal_amounts blocks it, the trigger
  -- returns NULL for the row (audit already logged by the trigger and commits with this return),
  -- v_id stays null, and we return Blocked with the wallet untouched. No compensation needed.
  begin
    insert into public.withdrawal_requests
      (user_id, amount_naira, fee_naira, payout_naira, bank_name, account_number, account_name, status, speed, idempotency_key)
    values
      (p_user_id, v_gross, v_fee, p_payout_naira, trim(p_bank_name), p_account_number, trim(p_account_name), 'Requested', v_speed,
       nullif(trim(coalesce(p_idempotency_key, '')), ''))
    returning id into v_id;
  exception when unique_violation then
    -- True concurrent replay: the wallet-row lock serialized us, the winner committed
    -- the same idempotency_key, and withdrawal_requests_idem_uidx stopped this insert.
    -- The sub-block rollback is confined to the failed insert (no deduction had happened
    -- yet), so this audit row commits on normal return. Exactly one deduction stands.
    perform public.log_wallet_block(p_user_id, 'withdraw', 'duplicate_replay',
      coalesce(nullif(trim(coalesce(p_idempotency_key, '')), ''), 'withdrawal_requests_idem_uidx'));
    return query select null::uuid, 0, 0, coalesce(p_payout_naira, 0), 'Blocked'::text, 'Blocked'::text, v_wallet.naira_balance,
      'Blocked: duplicate withdrawal request — already processed. Nothing was deducted twice.'::text;
    return;
  end;
  if v_id is null then
    return query select null::uuid, 0, 0, coalesce(p_payout_naira, 0), 'Blocked'::text, 'Blocked'::text, v_wallet.naira_balance,
      'Blocked: withdrawal amounts failed server check (payout + fee must equal deducted, fee 10% min ₦50).'::text;
    return;
  end if;

  update public.user_wallets set
    naira_balance = naira_balance - v_gross,
    bank_name = trim(p_bank_name), bank_account_number = p_account_number, bank_account_name = trim(p_account_name),
    updated_at = now()
  where user_id = p_user_id;

  insert into public.wallet_transactions (user_id, kind, amount_naira, amount_points, reference)
  values (p_user_id, 'withdrawal', -v_gross, 0,
    'Withdrawal requested — payout ' || p_payout_naira || ', fee ' || v_fee || ', total deducted ' || v_gross || ' (locked at request)');

  select uw.naira_balance into v_bal from public.user_wallets uw where uw.user_id = p_user_id;
  return query select v_id, v_gross, v_fee, p_payout_naira, 'Requested'::text, v_speed, coalesce(v_bal, 0), null::text;
end; $$;
revoke all on function public.request_withdrawal(uuid, int, text, text, text, text) from public, anon;
grant execute on function public.request_withdrawal(uuid, int, text, text, text, text) to authenticated;
