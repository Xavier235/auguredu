// Truthful campus presence (21 Dec 2026, Debola: "be able to tell when
// someone is online or not").
//
// The old chat header printed a green dot + "Active now" for literally
// everyone, signed in or long gone. Presence is now derived from a real
// heartbeat: profiles.last_seen_at, stamped by the signed-in client on
// sign-in and then every PRESENCE_HEARTBEAT_MS while signed in (see
// use-auth.tsx). Sign-out stamps NULL, so leaving reads as not active
// straight away; a closed tab simply goes stale on its own.
//
// Rule: seen within the last PRESENCE_ACTIVE_WINDOW_MS = "Active now".
// Older, NULL, or unparseable = "Not active now". Binary only — we never
// render a precise "last seen 2h ago" timestamp Debola did not ask for.

/** How often a signed-in tab stamps its own last_seen_at. */
export const PRESENCE_HEARTBEAT_MS = 60_000;

/**
 * How fresh a heartbeat must be to count as active. Three beats of slack
 * over the 60s heartbeat so a throttled background tab does not flicker
 * offline between beats.
 */
export const PRESENCE_ACTIVE_WINDOW_MS = 3 * 60_000;

export function isUserActive(
  lastSeenAt: string | null | undefined,
  now: Date | number = Date.now(),
): boolean {
  if (!lastSeenAt) return false;
  const seen = Date.parse(lastSeenAt);
  if (Number.isNaN(seen)) return false;
  const current = now instanceof Date ? now.getTime() : now;
  if (Number.isNaN(current)) return false;
  // A heartbeat slightly in the future (device clock a touch ahead of the
  // server stamp) is still fresh; age is simply negative here.
  return seen >= current - PRESENCE_ACTIVE_WINDOW_MS;
}

export function presenceLabel(
  lastSeenAt: string | null | undefined,
  now: Date | number = Date.now(),
): "Active now" | "Not active now" {
  return isUserActive(lastSeenAt, now) ? "Active now" : "Not active now";
}
