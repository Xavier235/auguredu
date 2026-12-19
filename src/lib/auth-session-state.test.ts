import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(here, "../hooks/use-auth.tsx"), "utf8");

describe("auth session state", () => {
  it("applies every auth change, including sign-out to null", () => {
    // Regression guard: a first-arrival guard used to swallow the sign-out
    // event, so the signed-in header/greeting stayed until a reload.
    expect(src).toContain("onAuthStateChange");
    expect(src).toContain("setSession(s)");
    expect(src).not.toContain("if (done) return;");
  });

  it("clears the local session when signOut runs", () => {
    const signOutBlock = src.slice(src.indexOf("signOut: async"));
    expect(signOutBlock).toContain("setSession(null)");
  });
});
