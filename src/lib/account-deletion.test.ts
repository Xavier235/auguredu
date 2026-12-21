import { describe, expect, it } from "vitest";
import {
  ACCOUNT_DELETION_CONFIRMATION,
  ACCOUNT_DELETION_NULL_OUTS,
  ACCOUNT_DELETION_STEPS,
  ACCOUNT_DELETION_STORAGE_BUCKETS,
  isDeletionConfirmed,
  isProtectedAccountEmail,
} from "./account-deletion";

describe("account deletion confirmation", () => {
  it("accepts only the exact DELETE word (trimmed)", () => {
    expect(isDeletionConfirmed("DELETE")).toBe(true);
    expect(isDeletionConfirmed("  DELETE  ")).toBe(true);
    expect(isDeletionConfirmed(ACCOUNT_DELETION_CONFIRMATION)).toBe(true);
  });

  it("rejects lookalikes, empty and non-strings", () => {
    for (const v of ["delete", "Delete", "DELETE ME", "", "  ", "DELET", null, undefined, 123]) {
      expect(isDeletionConfirmed(v)).toBe(false);
    }
  });
});

describe("protected founder account guard", () => {
  it("matches the admin email case-insensitively", () => {
    expect(isProtectedAccountEmail("AyindeAdebola9@Gmail.com", "ayindeadebola9@gmail.com")).toBe(true);
    expect(isProtectedAccountEmail(" student@school.edu ", "ayindeadebola9@gmail.com")).toBe(false);
  });

  it("never protects when either side is missing", () => {
    expect(isProtectedAccountEmail("", "")).toBe(false);
    expect(isProtectedAccountEmail(null, "a@b.com")).toBe(false);
    expect(isProtectedAccountEmail("a@b.com", undefined)).toBe(false);
  });
});

describe("deletion plan shape", () => {
  const keys = ACCOUNT_DELETION_STEPS.map((s) => `${s.table}.${s.column}`);

  it("has no duplicate table.column steps", () => {
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("covers the tables that hold a user's own rows", () => {
    for (const t of [
      "profiles.id",
      "study_profiles.user_id",
      "predictions.user_id",
      "notifications.user_id",
      "direct_messages.sender_id",
      "direct_messages.recipient_id",
      "chat_threads.user_id",
      "chat_messages_v2.user_id",
      "study_groups.created_by",
      "notes_market_listings.seller_id",
      "notes_market_purchases.buyer_id",
      "user_wallets.user_id",
      "wallet_transactions.user_id",
      "withdrawal_requests.user_id",
      "payment_requests.user_id",
      "push_subscriptions.user_id",
    ]) {
      expect(keys).toContain(t);
    }
  });

  it("deletes profiles last among public rows", () => {
    expect(ACCOUNT_DELETION_STEPS[ACCOUNT_DELETION_STEPS.length - 1]).toEqual({
      table: "profiles",
      column: "id",
    });
  });

  it("deletes children before their FK parents", () => {
    const at = (k: string) => keys.indexOf(k);
    expect(at("chat_messages_v2.user_id")).toBeLessThan(at("chat_threads.user_id"));
    expect(at("study_group_messages.user_id")).toBeLessThan(at("study_groups.created_by"));
    expect(at("study_group_members.user_id")).toBeLessThan(at("study_groups.created_by"));
    expect(at("notes_market_purchases.buyer_id")).toBeLessThan(at("notes_market_listings.seller_id"));
    expect(at("note_request_responses.seller_id")).toBeLessThan(at("note_requests.requester_id"));
  });

  it("nulls reviewer references instead of deleting other people's rows", () => {
    expect(ACCOUNT_DELETION_NULL_OUTS).toEqual([
      { table: "notes_market_listings", column: "reviewed_by" },
      { table: "notes_market_listings", column: "verified_by" },
      { table: "payment_requests", column: "reviewed_by" },
    ]);
  });

  it("removes the user's prefix in every upload bucket", () => {
    expect([...ACCOUNT_DELETION_STORAGE_BUCKETS].sort()).toEqual([
      "avatars",
      "campus-images",
      "chat-uploads",
      "note-attachments",
      "receipts",
    ]);
  });
});
