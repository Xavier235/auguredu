/*
 * Cloudflare Turnstile captcha — code-ready, disabled until a site key exists.
 *
 * Mechanism (chosen from the actual auth code): Supabase Auth native
 * captcha support. supabase-js accepts `captchaToken` on signUp,
 * signInWithPassword and signInWithOtp, and Supabase verifies the token
 * server-side against Cloudflare when captcha is enabled in the
 * Supabase project Auth settings with the Turnstile secret key.
 * That secret therefore never goes in the website or in Vercel — it
 * lives only in Supabase Dashboard → Authentication → Captcha, set by
 * Main after Debola saves his keys in the secure Wallet form.
 *
 * The only app env var is the PUBLIC site key:
 *   VITE_TURNSTILE_SITE_KEY — set in Vercel Production (and Preview
 *   when wanted), then rebuild/redeploy. Absent/empty = disabled:
 *   no widget is rendered and every auth call behaves exactly as it
 *   did before this code existed.
 */

export const TURNSTILE_REQUIRED_MESSAGE =
  "Please complete the security check below, then try again.";
export const TURNSTILE_EXPIRED_MESSAGE =
  "That security check expired. Please complete it again, then try again.";
export const TURNSTILE_LOAD_ERROR_MESSAGE =
  "The security check could not load. Please check your connection, then try again.";

export function turnstileSiteKeyFromEnv(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export const TURNSTILE_SITE_KEY = turnstileSiteKeyFromEnv(
  import.meta.env.VITE_TURNSTILE_SITE_KEY,
);

export function isTurnstileEnabled(
  siteKey: string | null | undefined = TURNSTILE_SITE_KEY,
): boolean {
  return Boolean(siteKey?.trim());
}

export type TurnstileGateResult =
  | { ok: true; token: string }
  | { ok: false; message: string };

/**
 * Gate an auth submit on the captcha token.
 * Disabled: always ok, empty token (today's behaviour, unchanged).
 * Enabled: a non-empty token is required; otherwise the caller shows
 * the plain message and does not call Supabase at all.
 */
export function turnstileGate(
  token: string | null | undefined,
  enabled: boolean,
): TurnstileGateResult {
  if (!enabled) return { ok: true, token: "" };
  const trimmed = (token ?? "").trim();
  if (trimmed) return { ok: true, token: trimmed };
  return { ok: false, message: TURNSTILE_REQUIRED_MESSAGE };
}

/**
 * The `captchaToken` fragment to spread into a Supabase auth options
 * object. Empty when there is no token, so disabled-mode calls send
 * exactly the same shape as before Turnstile existed.
 */
export function captchaTokenOption(
  token: string | null | undefined,
): { captchaToken: string } | Record<string, never> {
  const trimmed = (token ?? "").trim();
  return trimmed ? { captchaToken: trimmed } : {};
}
