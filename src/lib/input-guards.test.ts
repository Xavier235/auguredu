import { describe, expect, it } from "vitest";
import {
  BIO_MAX_LENGTH,
  isBioTooLong,
  normalizeEmail,
  passwordProblem,
} from "./input-guards";

describe("input guards (reference 84)", () => {
  it("bio limit: 500 characters pass, 501 fail, huge paste fails", () => {
    expect(BIO_MAX_LENGTH).toBe(500);
    expect(isBioTooLong("a".repeat(500))).toBe(false);
    expect(isBioTooLong("a".repeat(501))).toBe(true);
    expect(isBioTooLong("word ".repeat(5000))).toBe(true);
    expect(isBioTooLong(null)).toBe(false);
    expect(isBioTooLong(undefined)).toBe(false);
    expect(isBioTooLong("")).toBe(false);
  });

  it("password: spaces-only is refused at any length", () => {
    expect(passwordProblem(" ")).toMatch(/only spaces/);
    expect(passwordProblem("      ")).toMatch(/only spaces/);
    expect(passwordProblem("")).toMatch(/only spaces/);
  });

  it("password: short real passwords get the length message", () => {
    expect(passwordProblem("abc")).toBe("Password must be at least 6 characters.");
    expect(passwordProblem("ab cd")).toBe("Password must be at least 6 characters.");
  });

  it("password: real passwords with spaces inside pass", () => {
    expect(passwordProblem("correct horse")).toBeNull();
    expect(passwordProblem(" abc123 ")).toBeNull();
  });

  it("email normalization trims surrounding spaces only", () => {
    expect(normalizeEmail("  a@b.ng ")).toBe("a@b.ng");
    expect(normalizeEmail("a@b.ng")).toBe("a@b.ng");
    expect(normalizeEmail("   ")).toBe("");
  });
});
