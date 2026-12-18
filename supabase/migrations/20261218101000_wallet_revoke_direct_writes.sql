-- Phase 2 wallet security (step 2 of 2): remove direct browser wallet writes.
-- RUN ONLY AFTER step 1 (20261218100000_wallet_rpc_phase2.sql) is applied AND
-- the phase-2 app code is deployed and verified live. Running this earlier
-- breaks wallet writes in the old app (no fallback path then). Idempotent.
--
-- Effects:
--   * authenticated / anon / public lose ALL privileges (INSERT, UPDATE,
--     DELETE, TRUNCATE and any other default privilege) on
--     user_wallets, wallet_transactions and withdrawal_requests;
--     authenticated then gets SELECT back only.
--   * The old FOR ALL own-row policies are replaced with SELECT-own policies,
--     so students can still read their own wallet, ledger and withdrawals.
--   * All wallet mutations now go through security-definer RPCs
--     (ensure_my_wallet, spend_my_points, purchase_note_with_points,
--      reopen_group_with_points, request_withdrawal) or the service role
--     (server functions / verified Paystack credits), which bypass RLS.
--   * service_role keeps full grants so admin/server paths keep working.

alter table public.user_wallets enable row level security;
alter table public.wallet_transactions enable row level security;
alter table public.withdrawal_requests enable row level security;

revoke all on public.user_wallets from authenticated, anon, public;
revoke all on public.wallet_transactions from authenticated, anon, public;
revoke all on public.withdrawal_requests from authenticated, anon, public;

grant select on public.user_wallets to authenticated;
grant select on public.wallet_transactions to authenticated;
grant select on public.withdrawal_requests to authenticated;

grant select, insert, update, delete on public.user_wallets to service_role;
grant select, insert, update, delete on public.wallet_transactions to service_role;
grant select, insert, update, delete on public.withdrawal_requests to service_role;

drop policy if exists "own wallet" on public.user_wallets;
drop policy if exists "own wallet read" on public.user_wallets;
create policy "own wallet read" on public.user_wallets
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "own wallet tx" on public.wallet_transactions;
drop policy if exists "own wallet tx read" on public.wallet_transactions;
create policy "own wallet tx read" on public.wallet_transactions
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "own withdrawals" on public.withdrawal_requests;
drop policy if exists "own withdrawals read" on public.withdrawal_requests;
create policy "own withdrawals read" on public.withdrawal_requests
  for select to authenticated
  using (user_id = auth.uid());

-- End of step 2. Verify after running: a signed-in student can still open
-- Notes Market and see their wallet, but browser-side wallet UPDATE/INSERT
-- calls now fail — all money movement happens through the RPCs above.
