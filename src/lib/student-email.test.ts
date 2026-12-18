import { describe, expect, it } from "vitest";
import { friendlyAuthError } from "@/lib/student-email";

describe("friendlyAuthError", () => {
  it("maps bad credentials to one generic message", () => {
    expect(friendlyAuthError("Invalid login credentials")).toBe(
      "Incorrect email or password. Please try again.",
    );
  });

  it("does not confirm whether an email is already registered", () => {
    const msg = friendlyAuthError("User already registered");
    expect(msg).toBe("If you already have an account, try signing in.");
    expect(msg.toLowerCase()).not.toContain("already exists");
  });

  it("never echoes unknown provider detail verbatim", () => {
    const raw = "some internal provider detail 42";
    expect(friendlyAuthError(raw)).toBe("Something went wrong. Please try again.");
    expect(friendlyAuthError(raw)).not.toContain(raw);
    expect(friendlyAuthError(undefined)).toBe("Something went wrong. Please try again.");
  });

  it("keeps the rate-limit and password-length hints", () => {
    expect(friendlyAuthError("Email rate limit exceeded")).toContain("Too many attempts");
    expect(friendlyAuthError("Password should be at least 6 characters")).toContain("at least 6");
  });
});
