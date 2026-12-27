import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  assertMfaSatisfied,
  friendlyMfaError,
  isValidTotpCode,
  needsMfaChallenge,
  shouldBlockForMfa,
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
    expect(verifiedTotpFactors([verified, pending, phone]).map((f) => f.id)).toEqual([
      "f-verified",
    ]);
    expect(unverifiedTotpFactors([verified, pending, phone]).map((f) => f.id)).toEqual([
      "f-pending",
    ]);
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

describe("server-side MFA gate (shouldBlockForMfa / assertMfaSatisfied)", () => {
  it("blocks an aal1 session that still owes aal2, with a plain message", () => {
    const aal = { currentLevel: "aal1", nextLevel: "aal2" };
    expect(shouldBlockForMfa(aal, [verified])).toBe(true);
    expect(() => assertMfaSatisfied(aal, [verified])).toThrow(/authenticator code first/);
    expect(() => assertMfaSatisfied(aal, [verified])).toThrow(/aal2/);
  });

  it("allows users with no MFA requirement (nextLevel aal1)", () => {
    expect(shouldBlockForMfa({ currentLevel: "aal1", nextLevel: "aal1" }, [])).toBe(false);
    expect(() => assertMfaSatisfied({ currentLevel: "aal1", nextLevel: "aal1" }, [])).not.toThrow();
  });

  it("allows a session that has not finished enrolling a factor (no verified factor yet)", () => {
    expect(shouldBlockForMfa({ currentLevel: "aal1", nextLevel: "aal2" }, [pending])).toBe(false);
    expect(shouldBlockForMfa(null, null)).toBe(false);
  });

  it("allows the session once the code is confirmed (aal2) — the completion path is not locked out", () => {
    // Completing the challenge happens directly against Supabase Auth in
    // the browser, never through a server function, so it can reach aal2;
    // from that moment the server gate lets the same user through.
    expect(shouldBlockForMfa({ currentLevel: "aal2", nextLevel: "aal2" }, [verified])).toBe(false);
    expect(() =>
      assertMfaSatisfied({ currentLevel: "aal2", nextLevel: "aal2" }, [verified]),
    ).not.toThrow();
  });
});

describe("auth middleware wiring", () => {
  it("authenticated server functions check the assurance level on the server", () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const src = readFileSync(join(here, "../integrations/supabase/auth-middleware.ts"), "utf8");
    expect(src).toContain("getAuthenticatorAssuranceLevel");
    expect(src).toContain("assertMfaSatisfied");
  });
});
