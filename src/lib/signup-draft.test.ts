import { describe, expect, it } from "vitest";
import {
  clearSignupDraft,
  DISPLAY_NAME_MAX_LENGTH,
  isDisplayNameTooLong,
  readSignupDraft,
  saveSignupDraft,
  SIGNUP_DRAFT_STORAGE_KEY,
  SIGNUP_DRAFT_TTL_MS,
} from "@/lib/signup-draft";

function memoryStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => {
      values.delete(key);
    },
    setItem: (key, value) => {
      values.set(key, String(value));
    },
  };
}

describe("sign-up draft", () => {
  it("limits display names to 50 characters", () => {
    expect(DISPLAY_NAME_MAX_LENGTH).toBe(50);
    expect(isDisplayNameTooLong("a".repeat(50))).toBe(false);
    expect(isDisplayNameTooLong("a".repeat(51))).toBe(true);
  });

  it("stores and restores only the name and email", () => {
    const storage = memoryStorage();
    saveSignupDraft(storage, { name: "Ada Lovelace", email: "ada@example.com" }, 1_000);
    const record = JSON.parse(storage.getItem(SIGNUP_DRAFT_STORAGE_KEY)!);
    expect(record).toEqual({ name: "Ada Lovelace", email: "ada@example.com", savedAt: 1_000 });
    expect(JSON.stringify(record)).not.toMatch(/password|token|otp|secret/i);
    expect(readSignupDraft(storage, 1_001)).toEqual({
      name: "Ada Lovelace",
      email: "ada@example.com",
    });
  });

  it("expires and removes a draft after 30 minutes", () => {
    const storage = memoryStorage();
    saveSignupDraft(storage, { name: "Ada", email: "ada@example.com" }, 1_000);
    expect(readSignupDraft(storage, 1_000 + SIGNUP_DRAFT_TTL_MS - 1)).not.toBeNull();
    expect(readSignupDraft(storage, 1_000 + SIGNUP_DRAFT_TTL_MS)).toBeNull();
    expect(storage.getItem(SIGNUP_DRAFT_STORAGE_KEY)).toBeNull();
  });

  it("clears explicitly and rejects malformed or future-dated data", () => {
    const storage = memoryStorage();
    saveSignupDraft(storage, { name: "Ada", email: "ada@example.com" }, 1_000);
    clearSignupDraft(storage);
    expect(storage.getItem(SIGNUP_DRAFT_STORAGE_KEY)).toBeNull();
    storage.setItem(
      SIGNUP_DRAFT_STORAGE_KEY,
      JSON.stringify({ name: "Ada", email: "ada@example.com", savedAt: 2_000 }),
    );
    expect(readSignupDraft(storage, 1_000)).toBeNull();
    expect(storage.getItem(SIGNUP_DRAFT_STORAGE_KEY)).toBeNull();
  });

  it("does not restore data when storage is unavailable", () => {
    expect(readSignupDraft(null)).toBeNull();
    expect(() => saveSignupDraft(null, { name: "Ada", email: "ada@example.com" })).not.toThrow();
    expect(() => clearSignupDraft(null)).not.toThrow();
  });
});
