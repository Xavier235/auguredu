import { describe, expect, it } from "vitest";
import {
  isPaymentPhaseStale,
  nextPaymentPhase,
  paymentPhasePresentation,
  type PaymentPhase,
} from "./payment-phase";

describe("payment phase transitions", () => {
  it("starts synchronously from idle and from retryable terminal states", () => {
    expect(nextPaymentPhase("idle", "START")).toBe("starting");
    expect(nextPaymentPhase("failed", "START")).toBe("starting");
    expect(nextPaymentPhase("cancelled", "START")).toBe("starting");
    expect(nextPaymentPhase("blocked", "START")).toBe("starting");
  });

  it("never starts a second attempt while busy, confirmed or uncertain", () => {
    expect(nextPaymentPhase("starting", "START")).toBe("starting");
    expect(nextPaymentPhase("confirming", "START")).toBe("confirming");
    expect(nextPaymentPhase("success", "START")).toBe("success");
    expect(nextPaymentPhase("uncertain", "START")).toBe("uncertain");
  });

  it("moves starting to confirming only when verification actually starts", () => {
    expect(nextPaymentPhase("starting", "VERIFY_STARTED")).toBe("confirming");
    expect(nextPaymentPhase("idle", "VERIFY_STARTED")).toBe("idle");
  });

  it("reaches success only from confirming via a verified-success event", () => {
    expect(nextPaymentPhase("confirming", "VERIFIED_SUCCESS")).toBe("success");
  });

  it("never shows success from popup open/close alone", () => {
    const phases: PaymentPhase[] = [
      "idle",
      "starting",
      "confirming",
      "cancelled",
      "failed",
      "blocked",
      "uncertain",
    ];
    for (const phase of phases) {
      expect(nextPaymentPhase(phase, "POPUP_OPENED")).toBe(phase);
      expect(nextPaymentPhase(phase, "POPUP_CLOSED")).toBe(phase);
      expect(paymentPhasePresentation(nextPaymentPhase(phase, "POPUP_CLOSED")).showCheck).toBe(false);
    }
  });

  it("ignores a verified-success event that arrives without confirming", () => {
    expect(nextPaymentPhase("idle", "VERIFIED_SUCCESS")).toBe("idle");
    expect(nextPaymentPhase("starting", "VERIFIED_SUCCESS")).toBe("starting");
    expect(nextPaymentPhase("cancelled", "VERIFIED_SUCCESS")).toBe("cancelled");
    expect(nextPaymentPhase("failed", "VERIFIED_SUCCESS")).toBe("failed");
  });

  it("keeps the terminal outcome when late callbacks arrive after success", () => {
    expect(nextPaymentPhase("success", "CANCELLED")).toBe("success");
    expect(nextPaymentPhase("success", "FAILED")).toBe("success");
    expect(nextPaymentPhase("success", "VERIFY_FAILED")).toBe("success");
  });

  it("keeps uncertain terminal so a late cancel cannot flip it", () => {
    expect(nextPaymentPhase("uncertain", "CANCELLED")).toBe("uncertain");
    expect(nextPaymentPhase("confirming", "VERIFY_UNCERTAIN")).toBe("uncertain");
  });

  it("maps cancel, failure and blocked from in-flight phases only", () => {
    expect(nextPaymentPhase("starting", "CANCELLED")).toBe("cancelled");
    expect(nextPaymentPhase("confirming", "CANCELLED")).toBe("cancelled");
    expect(nextPaymentPhase("starting", "FAILED")).toBe("failed");
    expect(nextPaymentPhase("confirming", "VERIFY_FAILED")).toBe("failed");
    expect(nextPaymentPhase("starting", "BLOCKED")).toBe("blocked");
    expect(nextPaymentPhase("idle", "FAILED")).toBe("idle");
    expect(nextPaymentPhase("idle", "CANCELLED")).toBe("idle");
  });

  it("walks the full happy path: start, confirm, verified success", () => {
    let phase: PaymentPhase = "idle";
    phase = nextPaymentPhase(phase, "START");
    expect(phase).toBe("starting");
    phase = nextPaymentPhase(phase, "VERIFY_STARTED");
    expect(phase).toBe("confirming");
    phase = nextPaymentPhase(phase, "VERIFIED_SUCCESS");
    expect(phase).toBe("success");
    expect(paymentPhasePresentation(phase).showCheck).toBe(true);
  });

  it("RESET returns retryable states to idle but never clears success or uncertain", () => {
    expect(nextPaymentPhase("failed", "RESET")).toBe("idle");
    expect(nextPaymentPhase("cancelled", "RESET")).toBe("idle");
    expect(nextPaymentPhase("success", "RESET")).toBe("success");
    expect(nextPaymentPhase("uncertain", "RESET")).toBe("uncertain");
  });
});

describe("payment phase presentation", () => {
  it("gives every non-idle phase visible words, never animation alone", () => {
    const phases: PaymentPhase[] = [
      "starting",
      "confirming",
      "success",
      "cancelled",
      "failed",
      "blocked",
      "uncertain",
    ];
    for (const phase of phases) {
      const p = paymentPhasePresentation(phase);
      expect(p.label.length).toBeGreaterThan(0);
      expect(p.detail.length).toBeGreaterThan(0);
      expect(p.phase).toBe(phase);
    }
  });

  it("shows the check only for verified success", () => {
    expect(paymentPhasePresentation("success").showCheck).toBe(true);
    expect(paymentPhasePresentation("success").animation).toBe("success-check");
    const others: PaymentPhase[] = ["starting", "confirming", "cancelled", "failed", "blocked", "uncertain"];
    for (const phase of others) {
      expect(paymentPhasePresentation(phase).showCheck).toBe(false);
      expect(paymentPhasePresentation(phase).animation).not.toBe("success-check");
    }
  });

  it("marks only starting and confirming as busy", () => {
    expect(paymentPhasePresentation("starting").isBusy).toBe(true);
    expect(paymentPhasePresentation("confirming").isBusy).toBe(true);
    const rest: PaymentPhase[] = ["idle", "success", "cancelled", "failed", "blocked", "uncertain"];
    for (const phase of rest) {
      expect(paymentPhasePresentation(phase).isBusy).toBe(false);
    }
  });

  it("never offers a retry after success or while payment is uncertain", () => {
    expect(paymentPhasePresentation("success").canRetry).toBe(false);
    expect(paymentPhasePresentation("uncertain").canRetry).toBe(false);
    expect(paymentPhasePresentation("cancelled").canRetry).toBe(true);
    expect(paymentPhasePresentation("failed").canRetry).toBe(true);
    expect(paymentPhasePresentation("blocked").canRetry).toBe(true);
  });

  it("distinguishes cancelled, failed and blocked in plain words", () => {
    expect(paymentPhasePresentation("cancelled").label).toContain("cancelled");
    expect(paymentPhasePresentation("failed").label).toContain("failed");
    expect(paymentPhasePresentation("blocked").label).toContain("blocked");
    expect(paymentPhasePresentation("uncertain").label).toContain("do not pay again");
  });

  it("uses no animation for terminal non-success states", () => {
    const terminal: PaymentPhase[] = ["cancelled", "failed", "blocked", "uncertain"];
    for (const phase of terminal) {
      expect(paymentPhasePresentation(phase).animation).toBe("none");
    }
    expect(paymentPhasePresentation("starting").animation).toBe("starting");
    expect(paymentPhasePresentation("confirming").animation).toBe("confirming");
  });
});

describe("stale confirming guard", () => {
  it("flags a long-running confirming phase as stale", () => {
    expect(isPaymentPhaseStale("confirming", 1000, 1000 + 30000)).toBe(true);
    expect(isPaymentPhaseStale("confirming", 1000, 1000 + 29999)).toBe(false);
  });

  it("never flags other phases as stale", () => {
    const phases: PaymentPhase[] = ["idle", "starting", "success", "cancelled", "failed", "blocked", "uncertain"];
    for (const phase of phases) {
      expect(isPaymentPhaseStale(phase, 0, 999999999)).toBe(false);
    }
  });

  it("ignores non-finite timestamps", () => {
    expect(isPaymentPhaseStale("confirming", NaN, 1000)).toBe(false);
    expect(isPaymentPhaseStale("confirming", 0, Infinity)).toBe(false);
  });
});
