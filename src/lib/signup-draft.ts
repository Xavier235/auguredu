export const DISPLAY_NAME_MAX_LENGTH = 50;
export const SIGNUP_DRAFT_TTL_MS = 30 * 60 * 1000;
export const SIGNUP_DRAFT_STORAGE_KEY = "auguredu_signup_draft_v1";

type SignupDraft = { name: string; email: string };
type SignupDraftRecord = SignupDraft & { savedAt: number };
type DraftStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function isDisplayNameTooLong(value: string | null | undefined): boolean {
  return (value ?? "").length > DISPLAY_NAME_MAX_LENGTH;
}

export function readSignupDraft(
  storage: DraftStorage | null,
  now = Date.now(),
): SignupDraft | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(SIGNUP_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SignupDraftRecord>;
    if (
      typeof parsed.name !== "string" ||
      typeof parsed.email !== "string" ||
      typeof parsed.savedAt !== "number" ||
      !Number.isFinite(parsed.savedAt) ||
      parsed.savedAt > now ||
      now - parsed.savedAt >= SIGNUP_DRAFT_TTL_MS
    ) {
      storage.removeItem(SIGNUP_DRAFT_STORAGE_KEY);
      return null;
    }
    // Return only the two intentionally retained fields; never surface anything
    // else that might have been written by an older or malformed record.
    return { name: parsed.name.slice(0, DISPLAY_NAME_MAX_LENGTH), email: parsed.email };
  } catch {
    try {
      storage.removeItem(SIGNUP_DRAFT_STORAGE_KEY);
    } catch {
      /* storage may be unavailable */
    }
    return null;
  }
}

export function saveSignupDraft(
  storage: DraftStorage | null,
  draft: SignupDraft,
  now = Date.now(),
): void {
  if (!storage) return;
  try {
    storage.setItem(
      SIGNUP_DRAFT_STORAGE_KEY,
      JSON.stringify({
        name: draft.name.slice(0, DISPLAY_NAME_MAX_LENGTH),
        email: draft.email,
        savedAt: now,
      } satisfies SignupDraftRecord),
    );
  } catch {
    // Sign-up still works if browser storage is disabled or full.
  }
}

export function clearSignupDraft(storage: DraftStorage | null): void {
  if (!storage) return;
  try {
    storage.removeItem(SIGNUP_DRAFT_STORAGE_KEY);
  } catch {
    /* storage may be unavailable */
  }
}
