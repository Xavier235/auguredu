import { describe, expect, it } from "vitest";
import {
  PRESENCE_ACTIVE_WINDOW_MS,
  PRESENCE_HEARTBEAT_MS,
  isUserActive,
  presenceLabel,
} from "./presence";

// Presence derivation (21 Dec 2026): "Active now" must come from a fresh
// heartbeat timestamp, never be printed for everyone. These cases pin
// fresh vs stale vs missing vs broken values, plus the heartbeat/window
// relationship the client relies on.
const NOW = Date.parse("2026-12-21T14:00:00+01:00");
const iso = (msAgo: number) => new Date(NOW - msAgo).toISOString();

describe("isUserActive", () => {
  it("is active when seen just now or within the window", () => {
    expect(isUserActive(iso(0), NOW)).toBe(true);
    expect(isUserActive(iso(60_000), NOW)).toBe(true);
    expect(isUserActive(iso(PRESENCE_ACTIVE_WINDOW_MS - 1), NOW)).toBe(true);
  });

  it("is not active once the heartbeat is older than the window", () => {
    expect(isUserActive(iso(PRESENCE_ACTIVE_WINDOW_MS + 1), NOW)).toBe(false);
    expect(isUserActive(iso(60 * 60_000), NOW)).toBe(false);
  });

  it("is not active for null, empty, or unparseable timestamps", () => {
    expect(isUserActive(null, NOW)).toBe(false);
    expect(isUserActive(undefined, NOW)).toBe(false);
    expect(isUserActive("", NOW)).toBe(false);
    expect(isUserActive("not-a-date", NOW)).toBe(false);
  });

  it("treats a slightly future heartbeat (clock skew) as fresh", () => {
    expect(isUserActive(new Date(NOW + 30_000).toISOString(), NOW)).toBe(true);
  });

  it("accepts a Date for now as well as epoch ms", () => {
    expect(isUserActive(iso(10_000), new Date(NOW))).toBe(true);
    expect(isUserActive(iso(600_000), new Date(NOW))).toBe(false);
  });
});

describe("presenceLabel", () => {
  it("speaks in words: Active now vs Not active now, binary only", () => {
    expect(presenceLabel(iso(5_000), NOW)).toBe("Active now");
    expect(presenceLabel(iso(600_000), NOW)).toBe("Not active now");
    expect(presenceLabel(null, NOW)).toBe("Not active now");
  });
});

describe("heartbeat cadence", () => {
  it("beats at least about once a minute, with slack inside the window", () => {
    expect(PRESENCE_HEARTBEAT_MS).toBeGreaterThan(0);
    expect(PRESENCE_HEARTBEAT_MS).toBeLessThanOrEqual(60_000);
    expect(PRESENCE_ACTIVE_WINDOW_MS).toBeGreaterThan(PRESENCE_HEARTBEAT_MS * 2);
  });
});
