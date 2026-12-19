import { describe, expect, it } from "vitest";
import {
  MIN_WITHDRAWAL_PAYOUT_NAIRA,
  WITHDRAWAL_FEE_MIN_NAIRA,
  WITHDRAWAL_FEE_PERCENT,
  withdrawalBreakdown,
  withdrawalFeeNaira,
} from "./withdrawal-fee";

describe("withdrawal fee (10%, min ₦50, min payout ₦1,000)", () => {
  it("keeps the Debola-decided constants", () => {
    expect(WITHDRAWAL_FEE_PERCENT).toBe(10);
    expect(WITHDRAWAL_FEE_MIN_NAIRA).toBe(50);
    expect(MIN_WITHDRAWAL_PAYOUT_NAIRA).toBe(1000);
  });

  it("charges 10% on the minimum payout: ₦1,000 payout -> ₦100 fee -> ₦1,100 deducted", () => {
    expect(withdrawalFeeNaira(1000)).toBe(100);
    expect(withdrawalBreakdown(1000)).toEqual({ payout: 1000, fee: 100, gross: 1100 });
  });

  it("scales at 10% above the minimum fee", () => {
    expect(withdrawalFeeNaira(2000)).toBe(200);
    expect(withdrawalBreakdown(2000)).toEqual({ payout: 2000, fee: 200, gross: 2200 });
    expect(withdrawalFeeNaira(1050)).toBe(105);
  });

  it("never charges less than the ₦50 minimum fee on a positive payout", () => {
    expect(withdrawalFeeNaira(100)).toBe(50);
    expect(withdrawalFeeNaira(499)).toBe(50);
  });

  it("charges nothing on zero/negative/input-less payouts, the way the old code did", () => {
    expect(withdrawalFeeNaira(0)).toBe(0);
    expect(withdrawalFeeNaira(-500)).toBe(0);
    expect(withdrawalBreakdown(0)).toEqual({ payout: 0, fee: 0, gross: 0 });
  });
});
