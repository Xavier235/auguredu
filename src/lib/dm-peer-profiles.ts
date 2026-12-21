import { supabase } from "@/integrations/supabase/client";

// DM-peer profile read (21 Dec 2026, Debola chose: "Show their name +
// online in DM"). A student who is not discoverable in People cannot be
// read from the profiles table at all (owner-or-discoverable RLS), so
// their DM counterpart used to see only "Campus student" and no
// presence. The dm_peer_profiles view (migration 20261221170000)
// returns the header columns only for people the signed-in caller
// already has a direct_messages row with, in either direction.
//
// Use this ONLY to label people the caller is already DMing (the DM
// list rows and a DM thread header). Never use it for People search or
// @username lookup — non-discoverable people stay out of People.

export const DM_PEER_PROFILE_COLUMNS =
  "id, display_name, username, avatar_url, last_seen_at";

export type DmPeerProfile = {
  id: string;
  display_name: string | null;
  username: string | null;
  avatar_url: string | null;
  last_seen_at?: string | null;
};

/**
 * Fetch scoped DM-peer rows for the given ids as a Map by id. The view
 * itself gates rows on an existing DM pair with the signed-in caller,
 * so ids with no DM simply come back absent. Errors return an empty
 * Map: callers keep their existing fallbacks instead of breaking.
 */
export async function fetchDmPeerProfiles(
  ids: Array<string> | null | undefined,
): Promise<Map<string, DmPeerProfile>> {
  const wanted = [...new Set((ids ?? []).filter(Boolean))];
  const byId = new Map<string, DmPeerProfile>();
  if (!wanted.length) return byId;
  try {
    const { data } = await (supabase as any)
      .from("dm_peer_profiles")
      .select(DM_PEER_PROFILE_COLUMNS)
      .in("id", wanted);
    for (const row of ((data ?? []) as DmPeerProfile[])) {
      if (row?.id) byId.set(row.id, row);
    }
  } catch {
    // Scoped read failed (e.g. view not applied yet): callers fall back
    // to whatever the profiles table already gave them.
  }
  return byId;
}

/** Header label for a DM peer: real name, then handle, then fallback. */
export function dmPeerLabel(
  p: DmPeerProfile | null | undefined,
): string {
  return p?.display_name || (p?.username ? `@${p.username}` : "Campus student");
}
