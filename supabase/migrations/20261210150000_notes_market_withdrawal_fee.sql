-- Notes Market: 15% withdrawal fee (min ₦50, no cap) so Augur covers Paystack/transfer costs.
-- Idempotent — safe to run more than once in Supabase SQL Editor.
-- Seller credit logic is unchanged: full note price is credited to Available; the fee is only taken on withdrawal.
-- amount_naira on withdrawal_requests remains the GROSS deducted from Available balance.
-- fee_naira = 15% of payout (min ₦50, no cap) kept by Augur, payout_naira = amount actually sent to the seller's bank.
-- amount_naira = payout_naira + fee_naira (total deducted from Available balance).
-- Until this runs, the app falls back to the pre-fee insert shape and computes fee/payout client-side.

alter table public.withdrawal_requests
  add column if not exists fee_naira int not null default 0,
  add column if not exists payout_naira int not null default 0;

-- Backfill payout for rows that predate the fee columns (fee defaults to 0, so payout = amount).
update public.withdrawal_requests
set payout_naira = amount_naira
where payout_naira = 0 and amount_naira > 0;

-- Ledger: wallet_transactions already carries amount_naira + reference text.
-- No schema change needed there; withdrawal entries now use reference
-- 'Withdrawal requested — fee <fee>, payout <payout>' so the fee shows in history.
-- Add an index to spot fee-bearing withdrawals quickly.
create index if not exists withdrawal_requests_fee_idx
  on public.withdrawal_requests (fee_naira, created_at desc);
