/**
 * Small form guards from the unhappy-moments pass (reference 84):
 * a bio that cannot grow without limit, a password that is not just
 * spaces, a trimmed email, and a plain offline check before uploads.
 * Pure helpers only — callers keep owning their own toasts and saves.
 */

export const BIO_MAX_LENGTH = 500;

export function isBioTooLong(value: string | null | undefined): boolean {
  return (value ?? "").length > BIO_MAX_LENGTH;
}

/** Trim surrounding spaces from an email before it is sent anywhere. */
export function normalizeEmail(value: string): string {
  return value.trim();
}

/**
 * Why a new password is refused, or null when it passes.
 * A password made only of spaces is refused even when it is long
 * enough, because it is almost always a paste accident.
 */
export function passwordProblem(password: string): string | null {
  if (password.trim().length === 0) {
    return "Password cannot be only spaces. Use at least 6 real characters.";
  }
  if (password.length < 6) {
    return "Password must be at least 6 characters.";
  }
  return null;
}

/** True only when the browser positively reports no connection. */
export function looksOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

export const OFFLINE_UPLOAD_MESSAGE =
  "No connection right now — your file was not sent. Reconnect and tap again; nothing was lost.";
