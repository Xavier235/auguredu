import { describe, expect, it } from "vitest";
import {
  friendlyMfaError,
  isValidTotpCode,
  needsMfaChallenge,
  normalizeTotpCode,
  totpQrImageSrc,
  unverifiedTotpFactors,
  verifiedTotpFactors,
} from "./mfa";

const verified = { id: "f-verified", factor_type: "totp", status: "verified" };
const pending = { id: "f-pending", factor_type: "totp", status: "unverified" };

describe("normalizeTotpCode / isValidTotpCode", () => {
  it("strips spaces and dashes from pasted codes", () => {
    expect(normalizeTotpCode(" 123 456 ")).toBe("123456");
    expect(normalizeTotpCode("123-456")).toBe("123456");
    expect(isValidTotpCode("123 456")).toBe(true);
  });

  it("rejects short, long and non-digit codes", () => {
    expect(isValidTotpCode("12345")).toBe(false);
    expect(isValidTotpCode("1234567")).toBe(false);
    expect(isValidTotpCode("12a456")).toBe(false);
    expect(isValidTotpCode("")).toBe(false);
  });
});

describe("needsMfaChallenge", () => {
  it("challenges an aal1 session when a verified TOTP factor requires aal2", () => {
    expect(needsMfaChallenge({ currentLevel: "aal1", nextLevel: "aal2" }, [verified])).toBe(true);
  });

  it("does not gate users with no verified factor (no lockout on opt-in)", () => {
    expect(needsMfaChallenge({ currentLevel: "aal1", nextLevel: "aal1" }, [])).toBe(false);
    expect(needsMfaChallenge({ currentLevel: "aal1", nextLevel: "aal2" }, [pending])).toBe(false);
    expect(needsMfaChallenge({ currentLevel: "aal1", nextLevel: null }, null)).toBe(false);
  });

  it("does not re-challenge an already aal2 session", () => {
    expect(needsMfaChallenge({ currentLevel: "aal2", nextLevel: "aal2" }, [verified])).toBe(false);
  });
});

describe("factor classification", () => {
  it("separates verified and unverified TOTP factors and ignores other types", () => {
    const phone = { id: "f-phone", factor_type: "phone", status: "verified" };
    expect(verifiedTotpFactors([verified, pending, phone]).map((f) => f.id)).toEqual(["f-verified"]);
    expect(unverifiedTotpFactors([verified, pending, phone]).map((f) => f.id)).toEqual(["f-pending"]);
    expect(verifiedTotpFactors(null)).toEqual([]);
  });
});

describe("totpQrImageSrc", () => {
  it("prefixes a raw SVG payload and leaves data URIs alone", () => {
    expect(totpQrImageSrc("<svg><path/></svg>")).toContain("data:image/svg+xml");
    expect(totpQrImageSrc("data:image/svg+xml;utf-8,abc")).toBe("data:image/svg+xml;utf-8,abc");
    expect(totpQrImageSrc("")).toBe("");
  });
});

describe("friendlyMfaError", () => {
  it("maps wrong/expired code errors without echoing raw detail", () => {
    expect(friendlyMfaError("invalid TOTP code")).toContain("didn't match");
    expect(friendlyMfaError("challenge expired")).toContain("expired");
    const raw = "internal provider detail 42";
    expect(friendlyMfaError(raw)).not.toContain(raw);
    expect(friendlyMfaError(undefined)).toBe("Something went wrong. Please try again.");
  });
});
