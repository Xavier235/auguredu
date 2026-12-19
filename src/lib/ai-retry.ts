/**
 * Shared, user-safe wording for Augur AI provider failures.
 *
 * Server code (Gemini helper, voice routes) throws/returns these friendly
 * messages only. Provider status codes, raw provider JSON and provider
 * message text stay in server logs and must never reach the UI, so this
 * module also sanitises anything provider-shaped that slips through
 * (e.g. an older bundle or a defence-in-depth catch on the client).
 */

export const AI_BUSY_MESSAGE =
  "Augur AI is busy right now — please try again in a moment.";

export const AI_NO_ANSWER_MESSAGE =
  "Augur AI couldn't finish that answer — please try again in a moment.";

const PROVIDER_ERROR_PATTERN =
  /AI error \(\d+\)|AI model not found|Missing GEMINI_API_KEY|API key not valid|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|generativelanguage\.googleapis\.com/i;

function looksLikeProviderJson(message: string): boolean {
  const trimmed = message.trim();
  if (!trimmed.startsWith("{")) return false;
  return /"error"\s*:/.test(trimmed);
}

/**
 * Map any error-shaped value to a message that is safe to show a student.
 * Known product messages (premium, daily limit, moderation) pass through
 * untouched; anything provider-shaped becomes the friendly busy message.
 */
export function friendlyAiErrorMessage(raw: unknown): string {
  const message =
    raw instanceof Error
      ? raw.message
      : typeof raw === "string"
        ? raw
        : raw && typeof raw === "object" && "message" in (raw as any)
          ? String((raw as any).message ?? "")
          : "";
  const msg = String(message ?? "").trim();
  if (!msg) return "Something went wrong — please try again in a moment.";
  if (msg.includes(AI_BUSY_MESSAGE)) return AI_BUSY_MESSAGE;
  if (msg.includes(AI_NO_ANSWER_MESSAGE)) return AI_NO_ANSWER_MESSAGE;
  if (PROVIDER_ERROR_PATTERN.test(msg) || looksLikeProviderJson(msg)) {
    return AI_BUSY_MESSAGE;
  }
  return msg;
}

/** True when the failure is a transient provider failure worth a manual retry. */
export function isRetryableAiError(message: string): boolean {
  return message === AI_BUSY_MESSAGE || message === AI_NO_ANSWER_MESSAGE;
}

/**
 * True when `incoming` is the student retrying their last prompt after the
 * previous attempt saved the user message but never produced an answer
 * (e.g. the provider returned 503). Retrying must reuse that saved user
 * turn instead of inserting a duplicate user message (and, for Study
 * Buddy, instead of spending chat quota a second time).
 *
 * `last` is the newest persisted message in the thread, if any. Professor
 * prompts are stored with a "[Professor] " prefix, which is stripped here.
 */
export function isUnsentRetry(
  last: { role?: unknown; content?: unknown } | null | undefined,
  incoming: string,
): boolean {
  if (!last || last.role !== "user") return false;
  const wanted = String(incoming ?? "").trim();
  if (!wanted) return false;
  const saved = String(last.content ?? "")
    .replace(/^\[Professor\]\s*/, "")
    .trim();
  return saved.length > 0 && saved === wanted;
}
