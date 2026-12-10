# Augur.edu — security notes (Notes Market / wallet)

- Production code changes only via reviewed commit + push. No runtime AI edits production code,
  and no AI "hacks back" or promises that leaks are impossible.
- All balance / eligibility / withdrawal decisions are recomputed server-side (Postgres) from
  ledger rows. Client amounts are never trusted: the server recomputes the 15% fee (min ₦50),
  the gross deducted, speed, and eligibility, and deducts atomically in one transaction.
- RLS stays on for user_wallets, wallet_transactions, withdrawal_requests and
  notes_market_purchases. The Supabase service-role key is server-only (never VITE_).
- Paystack webhook signatures are verified server-side (HMAC-SHA512) before any credit.
- Blocked attempts (locked user trying to withdraw, tampered/negative amounts, replayed
  purchases, rate-limit hits) are written to public.wallet_audit_log and readable by the
  owner account (CREATOR_EMAIL). Throttles lock the action, not the account, pending owner review.
- Oga AI is content review only: it reads notes before they go live. It does not prove
  authorship and is not a security guard.
- Every blocked attempt also creates a wallet_security_alerts row + a 'security' notification
  for the owner account (href /notes-market, shown in the Notes tab). The action stays blocked
  automatically; the owner reviews the alert and decides next steps.
