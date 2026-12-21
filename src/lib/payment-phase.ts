/**
 * Payment phase presentation — one honest mapping from the real payment
 * state to what the student sees.
 *
 * Rules this encodes (Debola's payment-animation request, 21 Dec 2026):
 * - "starting" is set on the tap itself, in parallel with opening
 *   Paystack. Nothing here may add a delay before the popup: setting a
 *   phase is synchronous state, never a wait.
 * - "confirming" only while the server verification call is actually in
 *   flight (popup success alone is NOT confirmation).
 * - "success" is reachable only through a verified-success event from
 *   the confirming phase. Closing or cancelling the popup can never
 *   produce it.
 * - Cancelled, failed, blocked and uncertain are distinct terminal
 *   states, each with plain words and a safe retry. "uncertain" (money
 *   may have moved, confirmation did not arrive) never invites a second
 *   payment.
 * - Every phase carries visible text, so meaning never rides on the
 *   animation or colour alone. Under reduced motion the caller shows
 *   the same text with no travel/spin (animate-spin is already stilled
 *   by the site's reduced-motion CSS).
 *
 * This module is pure logic: components keep owning the real Paystack
 * calls, verification, idempotency and toasts exactly as before.
 */

export type PaymentPhase =
  | "idle"
  | "starting"
  | "confirming"
  | "success"
  | "cancelled"
  | "failed"
  | "blocked"
  | "uncertain";

export type PaymentEvent =
  | "START"
  | "VERIFY_STARTED"
  | "VERIFIED_SUCCESS"
  | "VERIFY_FAILED"
  | "VERIFY_UNCERTAIN"
  | "CANCELLED"
  | "FAILED"
  | "BLOCKED"
  | "POPUP_OPENED"
  | "POPUP_CLOSED"
  | "RESET";

export type PaymentAnimationKind =
  | "none"
  | "starting"
  | "confirming"
  | "success-check";

export interface PaymentPhasePresentation {
  phase: PaymentPhase;
  /** Short visible label for the payment control itself. */
  label: string;
  /** One plain-words line shown under/near the control. */
  detail: string;
  animation: PaymentAnimationKind;
  /** True only for the verified-success phase. */
  showCheck: boolean;
  /** True while a real payment step is in flight. */
  isBusy: boolean;
  /** True when the student can safely tap again to retry. */
  canRetry: boolean;
  ariaLive: "polite" | "assertive" | "off";
}

const PRESENTATIONS: Record<PaymentPhase, PaymentPhasePresentation> = {
  idle: {
    phase: "idle",
    label: "",
    detail: "",
    animation: "none",
    showCheck: false,
    isBusy: false,
    canRetry: true,
    ariaLive: "off",
  },
  starting: {
    phase: "starting",
    label: "Starting payment…",
    detail: "Opening your secure payment now.",
    animation: "starting",
    showCheck: false,
    isBusy: true,
    canRetry: false,
    ariaLive: "polite",
  },
  confirming: {
    phase: "confirming",
    label: "Confirming your payment…",
    detail: "Please wait — we are checking that your payment went through.",
    animation: "confirming",
    showCheck: false,
    isBusy: true,
    canRetry: false,
    ariaLive: "polite",
  },
  success: {
    phase: "success",
    label: "Payment confirmed",
    detail: "Payment confirmed. Your access is on.",
    animation: "success-check",
    showCheck: true,
    isBusy: false,
    canRetry: false,
    ariaLive: "polite",
  },
  cancelled: {
    phase: "cancelled",
    label: "Payment cancelled",
    detail: "Payment cancelled — nothing was taken. You can try again when ready.",
    animation: "none",
    showCheck: false,
    isBusy: false,
    canRetry: true,
    ariaLive: "polite",
  },
  failed: {
    phase: "failed",
    label: "Payment failed",
    detail: "Payment failed — nothing was taken. Please try again.",
    animation: "none",
    showCheck: false,
    isBusy: false,
    canRetry: true,
    ariaLive: "assertive",
  },
  blocked: {
    phase: "blocked",
    label: "Payment window blocked",
    detail: "Your payment window could not open. Please try again.",
    animation: "none",
    showCheck: false,
    isBusy: false,
    canRetry: true,
    ariaLive: "assertive",
  },
  uncertain: {
    phase: "uncertain",
    label: "Payment sent — please do not pay again",
    detail:
      "Your payment went through, but we could not confirm it yet. Please do not pay again — your access should appear shortly.",
    animation: "none",
    showCheck: false,
    isBusy: false,
    canRetry: false,
    ariaLive: "assertive",
  },
};

export function paymentPhasePresentation(phase: PaymentPhase): PaymentPhasePresentation {
  return PRESENTATIONS[phase];
}

/**
 * Phase transitions. The success rule is structural: VERIFIED_SUCCESS
 * only counts from "confirming" (i.e. after the popup reported success
 * AND the verification call was started). POPUP_OPENED / POPUP_CLOSED
 * never change the phase, so merely opening or closing the Paystack
 * window can never look like a confirmed payment. Once a terminal
 * phase (success / uncertain) is reached, late cancel/error callbacks
 * are ignored, matching the one-terminal-outcome guard in the flows.
 */
export function nextPaymentPhase(current: PaymentPhase, event: PaymentEvent): PaymentPhase {
  switch (event) {
    case "START":
      // A fresh attempt may begin from idle or any retryable terminal
      // state, never while busy or after a confirmed/uncertain payment.
      if (current === "idle" || current === "failed" || current === "cancelled" || current === "blocked") {
        return "starting";
      }
      return current;
    case "VERIFY_STARTED":
      return current === "starting" ? "confirming" : current;
    case "VERIFIED_SUCCESS":
      return current === "confirming" ? "success" : current;
    case "VERIFY_FAILED":
      return current === "confirming" ? "failed" : current;
    case "VERIFY_UNCERTAIN":
      return current === "confirming" ? "uncertain" : current;
    case "CANCELLED":
      if (current === "starting" || current === "confirming") return "cancelled";
      return current;
    case "FAILED":
      if (current === "starting" || current === "confirming") return "failed";
      return current;
    case "BLOCKED":
      if (current === "starting" || current === "confirming") return "blocked";
      return current;
    case "POPUP_OPENED":
    case "POPUP_CLOSED":
      return current;
    case "RESET":
      return current === "success" || current === "uncertain" ? current : "idle";
  }
}

/**
 * Long-pending guard: a confirming phase that has run past the stale
 * window is reported as stale so callers can swap the endless spinner
 * for the honest uncertain words. Pure check only — no timer here, so
 * nothing spins or wakes up on its own.
 */
export function isPaymentPhaseStale(
  phase: PaymentPhase,
  startedAtMs: number,
  nowMs: number,
  staleAfterMs: number = 30000,
): boolean {
  if (phase !== "confirming") return false;
  if (!Number.isFinite(startedAtMs) || !Number.isFinite(nowMs)) return false;
  return nowMs - startedAtMs >= staleAfterMs;
}
