// Withdrawal fee maths (shared by the marketplace wallet UI).
// The server recomputes the fee on every request (request_withdrawal RPC +
// guard_withdrawal_amounts trigger, see supabase/migrations/
// 20261219120000_withdrawal_fee_10pct.sql) -- these helpers only DRIVE the
// display and the client-side pre-checks; the deduction itself is server-side.
export const WITHDRAWAL_FEE_PERCENT = 10; // 10% fee on every withdrawal so Augur covers Paystack/transfer costs
export const WITHDRAWAL_FEE_MIN_NAIRA = 50; // minimum fee ₦50 (covers transfer cost on small payouts)
export const MIN_WITHDRAWAL_PAYOUT_NAIRA = 1000; // minimum amount the seller must RECEIVE (payout) — fee is added on top, no maximum cap
export function withdrawalFeeNaira(payoutNaira: number): number {
  const p = Math.floor(Number(payoutNaira) || 0);
  if (p <= 0) return 0;
  const raw = Math.round((p * WITHDRAWAL_FEE_PERCENT) / 100);
  return Math.max(WITHDRAWAL_FEE_MIN_NAIRA, raw);
}
export function withdrawalBreakdown(payoutNaira: number): { payout: number; fee: number; gross: number } {
  const payout = Math.floor(Number(payoutNaira) || 0);
  const fee = withdrawalFeeNaira(payout);
  return { payout, fee, gross: payout + fee };
}
