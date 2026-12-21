import { describe, expect, it } from "vitest";
import {
  TURNSTILE_EXPIRED_MESSAGE,
  TURNSTILE_REQUIRED_MESSAGE,
  captchaTokenOption,
  isTurnstileEnabled,
  turnstileGate,
  turnstileSiteKeyFromEnv,
} from "./turnstile";

describe("turnstile env gate (disabled by default)", () => {
  it("treats absent, empty and whitespace keys as disabled", () => {
    expect(isTurnstileEnabled(undefined)).toBe(false);
    expect(isTurnstileEnabled("")).toBe(false);
    expect(isTurnstileEnabled("   ")).toBe(false);
    expect(isTurnstileEnabled(null)).toBe(false);
  });

  it("treats a present key as enabled and trims env values", () => {
    expect(isTurnstileEnabled("test-site-key")).toBe(true);
    expect(isTurnstileEnabled("  test-site-key  ")).toBe(true);
    expect(turnstileSiteKeyFromEnv("  abc  ")).toBe("abc");
    expect(turnstileSiteKeyFromEnv(undefined)).toBe("");
    expect(turnstileSiteKeyFromEnv(123)).toBe("");
  });
});

describe("turnstileGate", () => {
  it("disabled mode: submit proceeds as today with no token", () => {
    expect(turnstileGate("", false)).toEqual({ ok: true, token: "" });
    expect(turnstileGate(undefined, false)).toEqual({ ok: true, token: "" });
    // Even a stray token is dropped in disabled mode so the auth call
    // shape stays exactly as before.
    expect(turnstileGate("whatever", false)).toEqual({ ok: true, token: "" });
  });

  it("enabled mode: blocks submit without a token, with a plain message", () => {
    expect(turnstileGate("", true)).toEqual({
      ok: false,
      message: TURNSTILE_REQUIRED_MESSAGE,
    });
    expect(turnstileGate("   ", true).ok).toBe(false);
    expect(turnstileGate(null, true).ok).toBe(false);
  });

  it("enabled mode: passes a trimmed token through", () => {
    expect(turnstileGate("  tok-1  ", true)).toEqual({ ok: true, token: "tok-1" });
  });

  it("expired message is plain words, not a code", () => {
    expect(TURNSTILE_EXPIRED_MESSAGE).toContain("expired");
    expect(TURNSTILE_EXPIRED_MESSAGE).toContain("again");
  });
});

describe("captchaTokenOption", () => {
  it("is empty with no token, so disabled-mode calls are unchanged", () => {
    expect(captchaTokenOption("")).toEqual({});
    expect(captchaTokenOption(undefined)).toEqual({});
    expect(captchaTokenOption("   ")).toEqual({});
    expect(Object.keys(captchaTokenOption("")).length).toBe(0);
  });

  it("carries the token for Supabase when one exists", () => {
    expect(captchaTokenOption("tok-1")).toEqual({ captchaToken: "tok-1" });
    expect(captchaTokenOption("  tok-1 ")).toEqual({ captchaToken: "tok-1" });
  });
});
