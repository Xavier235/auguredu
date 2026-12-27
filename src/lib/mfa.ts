// Opt-in TOTP two-factor helpers for AugurEdu accounts.
// Pure state/code handling only: no secrets are stored, logged or persisted here.
// The enrollment secret/QR is shown transiently in the owning user's browser
// by the settings component and cleared from state once setup finishes.

export type MfaFactorLike = {
  id: string;
  factor_type?: string | null;
  friendly_name?: string | null;
  status?: string | null;
  created_at?: string | null;
};

export type AalInfo = {
  currentLevel: string | null;
  nextLevel: string | null;
};

/** Strip spaces/dashes pasted from an authenticator display. Digits only kept. */
export function normalizeTotpCode(input: string): string {
  return (input ?? "").replace(/[\s-]/g, "");
}

export function isValidTotpCode(input: string): boolean {
  return /^\d{6}$/.test(normalizeTotpCode(input));
}

/** Supabase returns an SVG payload for the QR code; build a safe img src. */
export function totpQrImageSrc(qrCode: string): string {
  const value = (qrCode ?? "").trim();
  if (!value) return "";
  if (value.startsWith("data:")) return value;
  if (value.startsWith("<svg")) return `data:image/svg+xml;utf8,${encodeURIComponent(value)}`;
  return `data:image/svg+xml;utf-8,${value}`;
}

export function verifiedTotpFactors(factors: MfaFactorLike[] | null | undefined): MfaFactorLike[] {
  return (factors ?? []).filter((f) => f.factor_type === "totp" && f.status === "verified");
}

export function unverifiedTotpFactors(factors: MfaFactorLike[] | null | undefined): MfaFactorLike[] {
  return (factors ?? []).filter((f) => f.factor_type === "totp" && f.status !== "verified");
}

/**
 * A sign-in challenge is needed only when the user has a verified TOTP
 * factor (so nextLevel is aal2) and this session is still aal1.
 * Users without a verified factor are never gated, so opting in can
 * never lock out existing or Google-only accounts.
 */
export function needsMfaChallenge(
  aal: AalInfo | null | undefined,
  factors: MfaFactorLike[] | null | undefined,
): boolean {
  if (!aal) return false;
  return aal.currentLevel === "aal1" && aal.nextLevel === "aal2" && verifiedTotpFactors(factors).length > 0;
}

/**
 * Server-side gate decision, shared by the auth middleware: block only an
 * aal1 session that still owes aal2. Completing the code itself never goes
 * through a server function (the gate calls Supabase Auth directly from the
 * browser), so blocking here cannot dead-end the challenge: once verified
 * the session is aal2 and this returns false.
 */
export const MFA_REQUIRED_MESSAGE =
  "Confirm with your authenticator code first, then try again. (aal2)";

export function shouldBlockForMfa(
  aal: AalInfo | null | undefined,
  factors: MfaFactorLike[] | null | undefined,
): boolean {
  return needsMfaChallenge(aal, factors);
}

export function assertMfaSatisfied(
  aal: AalInfo | null | undefined,
  factors: MfaFactorLike[] | null | undefined,
): void {
  if (shouldBlockForMfa(aal, factors)) {
    throw new Error(MFA_REQUIRED_MESSAGE);
  }
}

export function friendlyMfaError(raw: string | undefined | null): string {
  const m = (raw ?? "").toLowerCase();
  if (m.includes("invalid") && (m.includes("code") || m.includes("otp") || m.includes("totp"))) {
    return "That code didn't match. Check the 6 digits in your authenticator app and try again.";
  }
  if (m.includes("expired")) {
    return "That code has expired. Wait for a fresh code in your authenticator app and try again.";
  }
  if (m.includes("too many") || m.includes("rate limit")) {
    return "Too many attempts — wait a moment and try again.";
  }
  if (m.includes("aal2") || m.includes("assurance")) {
    return "Confirm with your authenticator code first, then try again.";
  }
  if (m.includes("factor") && (m.includes("not found") || m.includes("does not exist"))) {
    return "That authenticator is no longer on your account. Refresh this page and try again.";
  }
  if (m.includes("mfa") && (m.includes("disabled") || m.includes("not enabled") || m.includes("not allowed"))) {
    return "Authenticator sign-in isn't enabled for this account yet. Please try again later.";
  }
  return "Something went wrong. Please try again.";
}
