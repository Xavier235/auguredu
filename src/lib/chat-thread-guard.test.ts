import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createThreadLoadGuard, shouldApplyThreadResult } from "./chat-thread-guard";

const here = dirname(fileURLToPath(import.meta.url));

describe("createThreadLoadGuard", () => {
  it("drops a slow earlier thread load that resolves after switching (out of order)", () => {
    const guard = createThreadLoadGuard();
    // Open chat A, its load is still in flight...
    const loadA = guard.begin("thread-a");
    // ...the student taps chat B, which starts loading.
    const loadB = guard.begin("thread-b");
    // B arrives first and shows. Then A's slow reply finally lands:
    // on the old code this overwrote B's screen with A's messages.
    expect(guard.isCurrent(loadB)).toBe(true);
    expect(guard.isCurrent(loadA)).toBe(false);
  });

  it("only the newest load of the same thread may apply", () => {
    const guard = createThreadLoadGuard();
    const first = guard.begin("thread-a");
    const second = guard.begin("thread-a");
    expect(guard.isCurrent(first)).toBe(false);
    expect(guard.isCurrent(second)).toBe(true);
  });

  it("no token applies after the thread is closed", () => {
    const guard = createThreadLoadGuard();
    const load = guard.begin("thread-a");
    guard.invalidate();
    expect(guard.isCurrent(load)).toBe(false);
    expect(guard.activeThreadId()).toBeNull();
  });
});

describe("shouldApplyThreadResult", () => {
  it("applies only while the same thread is still open", () => {
    expect(shouldApplyThreadResult("a", "a")).toBe(true);
    expect(shouldApplyThreadResult("a", "b")).toBe(false);
  });

  it("allows the result when no thread switch has happened yet (just-created thread)", () => {
    expect(shouldApplyThreadResult("a", null)).toBe(true);
    expect(shouldApplyThreadResult("a", undefined)).toBe(true);
  });
});

describe("chat screen wiring", () => {
  it("the load effect and reloads go through the guard", () => {
    const src = readFileSync(join(here, "../routes/chat.tsx"), "utf8");
    expect(src).toContain("createThreadLoadGuard");
    expect(src).toContain("isCurrent(token)");
    expect(src).toContain("shouldApplyThreadResult");
  });
});
