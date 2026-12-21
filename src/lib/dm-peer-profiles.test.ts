import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";

// DM-peer scoped read (21 Dec 2026, Debola chose "Show their name +
// online in DM"): the dm_peer_profiles view returns header columns
// only for people the signed-in caller already DMs with, so a
// non-discoverable DM counterpart shows their real name and truthful
// presence in the DM list and DM header, while People search and
// group headers stay exactly as private as before.

const mocks = vi.hoisted(() => ({
  rows: [] as Array<{
    id: string;
    display_name: string | null;
    username: string | null;
    avatar_url: string | null;
    last_seen_at: string | null;
  }>,
  fail: false,
  inCalls: [] as string[][],
  fromCalls: [] as string[],
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => {
      mocks.fromCalls.push(table);
      return {
        select: () => ({
          in: async (_col: string, ids: string[]) => {
            mocks.inCalls.push(ids);
            if (mocks.fail) throw new Error("view unavailable");
            return { data: mocks.rows };
          },
        }),
      };
    },
  },
}));

import { dmPeerLabel, fetchDmPeerProfiles } from "@/lib/dm-peer-profiles";

const migration = readFileSync(
  new URL("../../supabase/migrations/20261221170000_dm_peer_profiles.sql", import.meta.url),
  "utf8",
);
const campus = readFileSync(new URL("../routes/campus.tsx", import.meta.url), "utf8");
const chatThread = readFileSync(
  new URL("../routes/campus.chat.$thread.tsx", import.meta.url),
  "utf8",
);

describe("dm peer scoped profile fetch", () => {
  it("queries the scoped view once with deduped ids and maps rows by id", async () => {
    mocks.rows = [
      { id: "a", display_name: "Ada Test", username: "ada", avatar_url: null, last_seen_at: "2026-12-21T10:00:00Z" },
    ];
    mocks.inCalls = [];
    mocks.fromCalls = [];
    const byId = await fetchDmPeerProfiles(["a", "a", "b", ""]);
    expect(mocks.fromCalls).toEqual(["dm_peer_profiles"]);
    expect(mocks.inCalls).toEqual([["a", "b"]]);
    expect(byId.get("a")?.display_name).toBe("Ada Test");
    expect(byId.has("b")).toBe(false);
  });

  it("does not query at all when there are no ids", async () => {
    mocks.fromCalls = [];
    const byId = await fetchDmPeerProfiles([]);
    expect(byId.size).toBe(0);
    expect(mocks.fromCalls).toEqual([]);
    const byId2 = await fetchDmPeerProfiles(null);
    expect(byId2.size).toBe(0);
  });

  it("returns an empty map instead of throwing when the read fails", async () => {
    mocks.fail = true;
    const byId = await fetchDmPeerProfiles(["a"]);
    expect(byId.size).toBe(0);
    mocks.fail = false;
  });
});

describe("dm peer label", () => {
  it("prefers the real display name, then the handle, then the fallback", () => {
    expect(dmPeerLabel({ display_name: "Ada Test", username: "ada" })).toBe("Ada Test");
    expect(dmPeerLabel({ display_name: null, username: "ada" })).toBe("@ada");
    expect(dmPeerLabel({ display_name: "", username: "ada" })).toBe("@ada");
    expect(dmPeerLabel({ display_name: null, username: null })).toBe("Campus student");
    expect(dmPeerLabel(null)).toBe("Campus student");
    expect(dmPeerLabel(undefined)).toBe("Campus student");
  });
});

describe("dm_peer_profiles migration stays least-exposure", () => {
  it("is a security-barrier view gated on an existing DM pair either way", () => {
    expect(migration).toContain("security_barrier = true");
    expect(migration).toContain("public.dm_peer_profiles");
    expect(migration).toContain("d.sender_id = auth.uid() and d.recipient_id = p.id");
    expect(migration).toContain("d.recipient_id = auth.uid() and d.sender_id = p.id");
    expect(migration).toContain("exists (");
  });

  it("selects only the five header columns, never private columns", () => {
    const start = migration.indexOf("create or replace view");
    const viewBody = migration.slice(start, migration.indexOf("\n);", start));
    expect(viewBody).toContain("p.display_name");
    expect(viewBody).toContain("p.username");
    expect(viewBody).toContain("p.avatar_url");
    expect(viewBody).toContain("p.last_seen_at");
    expect(viewBody).not.toContain("email");
    expect(viewBody).not.toContain("subscription_tier");
    expect(viewBody).not.toContain("subscription_expires_at");
  });

  it("is signed-in only: anon revoked, authenticated granted", () => {
    expect(migration).toContain("revoke all on public.dm_peer_profiles from public, anon;");
    expect(migration).toContain("grant select on public.dm_peer_profiles to authenticated;");
    expect(migration).toContain("revoke insert, update, delete, truncate, references, trigger");
  });
});

describe("scoped read is wired into DM paths only, not People search", () => {
  it("campus list uses the helper only in the DM-peer merge", () => {
    expect(campus).toContain("fetchDmPeerProfiles(missingPeerIds)");
    // The routes never query the view directly; the helper owns that.
    expect(campus).not.toContain('from("dm_peer_profiles")');
    expect(chatThread).not.toContain('from("dm_peer_profiles")');
  });

  it("dm thread header falls back to the scoped read and refreshes presence", () => {
    expect(chatThread).toContain("fetchDmPeerProfiles([parsed.id])");
    expect(chatThread).toContain("dmPeerLabel(p)");
    expect(chatThread).toContain("fetchDmPeerProfiles([peerId])");
    expect(chatThread).toContain("setInterval");
  });

  it("people search fallback still queries profiles alone", () => {
    // The @username search block must keep reading profiles (RLS
    // owner-or-discoverable), so non-discoverable people never appear
    // in search just because this scoped DM read exists.
    const searchBlock = campus.slice(campus.indexOf("Username-first fallback"));
    expect(searchBlock).not.toContain("fetchDmPeerProfiles");
    expect(searchBlock).not.toContain("dm_peer_profiles");
  });
});
