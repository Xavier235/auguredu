import { describe, expect, it } from "vitest";
import { isNoteAttachmentEntitled } from "./notes-attachment-entitlement";

describe("note attachment entitlement", () => {
  it("allows the paid buyer", () => {
    expect(isNoteAttachmentEntitled({ userId: "buyer", sellerId: "seller", priceNaira: 500, reviewStatus: "approved", hasPaidPurchase: true })).toBe(true);
  });
  it("allows the seller and the admin", () => {
    expect(isNoteAttachmentEntitled({ userId: "seller", sellerId: "seller", priceNaira: 500 })).toBe(true);
    expect(isNoteAttachmentEntitled({ userId: "boss", isAdmin: true, sellerId: "seller", priceNaira: 500 })).toBe(true);
  });
  it("allows any signed-in student for a free approved note", () => {
    expect(isNoteAttachmentEntitled({ userId: "anyone", sellerId: "seller", priceNaira: 0, reviewStatus: "approved" })).toBe(true);
  });
  it("denies a non-buyer for a paid note and denies free notes that are not approved", () => {
    expect(isNoteAttachmentEntitled({ userId: "stranger", sellerId: "seller", priceNaira: 500, reviewStatus: "approved" })).toBe(false);
    expect(isNoteAttachmentEntitled({ userId: "anyone", sellerId: "seller", priceNaira: 0, reviewStatus: "pending_review" })).toBe(false);
    expect(isNoteAttachmentEntitled({ userId: "" })).toBe(false);
  });
});
