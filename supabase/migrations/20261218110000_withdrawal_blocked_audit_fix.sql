-- Withdrawal blocked-attempt audit fix (18 Dec 2026, test-account run finding).
-- Bug: request_withdrawal called log_wallet_block() and then RAISEd. The raise aborts the
-- PostgREST transaction, so the audit/alert inserts rolled back and blocked attempts left
-- no wallet_audit_log row (verified live with a throwaway test user: 3 blocks, 0 audit rows).
-- Fix: blocked branches now log first, then RETURN a 'Blocked' row (status + blocked_message)
-- instead of raising, so the transaction commits and the audit row persists. Nothing is
-- deducted on a Blocked return (same checks, same order, same messages as the raise version).
-- The app handles status='Blocked' fail-closed (no local mutation) in notes-market.tsx.
-- Return shape gains blocked_message, so the old function is dropped first.
-- Trigger guards (guard_withdrawal_amounts / guard_purchase_replay) still raise by design:
-- a trigger must abort the row to block it, so their log lines cannot commit in the same
-- transaction either; authenticated direct withdrawal writes are already grant-denied.

drop function if exists public.request_withdrawal(uuid, int, text, text, text, text);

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

  v_fee := greatest(50, round(p_payout_naira * 0.15)::int);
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
  return query select v_id, v_gross, v_fee, p_payout_naira, 'Requested'::text, v_speed, coalesce(v_bal, 0), null::text;
end; $$;
revoke all on function public.request_withdrawal(uuid, int, text, text, text, text) from public, anon;
grant execute on function public.request_withdrawal(uuid, int, text, text, text, text) to authenticated;
select pg_notify('pgrst', 'reload schema');
