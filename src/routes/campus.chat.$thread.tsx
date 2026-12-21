import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, Loader2, LogIn } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { DirectChat } from "@/components/direct-chat";
import { GroupChat } from "@/components/group-chat";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { pageMeta, canonical } from "@/lib/seo";
import { toast } from "sonner";
import { resolveRole, type Role } from "@/lib/roles";
import { fetchDmPeerProfiles, dmPeerLabel } from "@/lib/dm-peer-profiles";

export const Route = createFileRoute("/campus/chat/$thread")({
  head: ({ params }: { params: { thread: string } }) => ({
    meta: pageMeta({
      title: "Campus chat | Augur.edu",
      description: "Full-screen Campus chat.",
      path: `/campus/chat/${params.thread}`,
    }),
    links: canonical(`/campus/chat/${params.thread}`),
  }),
  component: CampusThreadPage,
});

type PublicProfile = {
  id: string;
  display_name: string | null;
  username: string | null;
  avatar_url: string | null;
  subscription_tier?: string | null;
  last_seen_at?: string | null;
};

function parseThread(thread: string) {
  const m = thread.match(/^(dm|group)-([a-f0-9-]+)$/i);
  if (!m) return null;
  return { kind: m[1].toLowerCase(), id: m[2] } as const;
}

function CampusThreadPage() {
  const { thread } = Route.useParams();
  const { user } = useAuth();
  const parsed = parseThread(thread);

  const [loading, setLoading] = useState(true);
  const [senderName, setSenderName] = useState("Student");
  const [peerLabel, setPeerLabel] = useState("Campus student");
  const [peerUsername, setPeerUsername] = useState<string | undefined>();
  const [peerAvatarUrl, setPeerAvatarUrl] = useState<string | null>(null);
  const [peerLastSeenAt, setPeerLastSeenAt] = useState<string | null>(null);
  const [myRole, setMyRole] = useState<Role>("Student");
  const [peerRole, setPeerRole] = useState<Role>("Student");
  const [groupName, setGroupName] = useState<string | undefined>();
  const [groupNameMissing, setGroupNameMissing] = useState(false);
  const [memberCount, setMemberCount] = useState<number | null>(null);
  const [joining, setJoining] = useState(false);
  const [isMember, setIsMember] = useState(true);

  useEffect(() => {
    let alive = true;
    async function load() {
      setLoading(true);
      setGroupNameMissing(false);
      if (!user || !parsed) {
        if (alive) setLoading(false);
        return;
      }
      // My display name for outbound messages.
      // Keep my avatar in a plain local too: React state updates are async,
      // so the self-DM branch below must not read state set moments earlier
      // (it would still hold the initial null and the header fell back to
      // initials even though a profile picture exists).
      let myAvatar: string | null = null;
      let myLastSeenAt: string | null = null;
      try {
        const { data: mine } = await supabase
          .from("profiles")
          .select("id, display_name, username, avatar_url, subscription_tier, last_seen_at")
          .eq("id", user.id)
          .maybeSingle();
        const p = mine as PublicProfile | null;
        if (alive) {
          myAvatar = p?.avatar_url ?? null;
          myLastSeenAt = p?.last_seen_at ?? null;
          setMyRole(resolveRole({ email: user.email, subscriptionTier: p?.subscription_tier }));
          setSenderName(
            p?.display_name || (p?.username ? `@${p.username}` : user.email?.split("@")[0] || "Student"),
          );
        }
      } catch {}

      if (parsed.kind === "dm") {
        if (parsed.id === user.id) {
          if (alive) {
            setPeerLabel("You");
            setPeerUsername(undefined);
            setPeerAvatarUrl(myAvatar);
            setPeerLastSeenAt(myLastSeenAt);
            setLoading(false);
          }
          return;
        }
        try {
          const { data } = await supabase
            .from("profiles")
            .select("id, display_name, username, avatar_url, subscription_tier, last_seen_at")
            .eq("id", parsed.id)
            .maybeSingle();
          let p = data as PublicProfile | null;
          // Scoped DM-peer fallback (Debola chose "Show their name +
          // online in DM"): when profiles RLS returns no row because
          // this peer is not discoverable, read the dm_peer_profiles
          // view, which allows header columns only for an existing DM
          // pair with the signed-in caller. Role keeps its Student
          // default here: the scoped view carries no tier column.
          if (!p) {
            const scopedById = await fetchDmPeerProfiles([parsed.id]);
            const scoped = scopedById.get(parsed.id);
            if (scoped) p = scoped as PublicProfile;
          }
          if (alive) {
            setPeerLabel(dmPeerLabel(p));
            setPeerUsername(p?.username ?? undefined);
            setPeerAvatarUrl(p?.avatar_url ?? null);
            setPeerLastSeenAt(p?.last_seen_at ?? null);
            setPeerRole(resolveRole({ subscriptionTier: (p as any)?.subscription_tier }));
            setLoading(false);
          }
        } catch {
          if (alive) setLoading(false);
        }
        return;
      }

      // Group thread.
      try {
        const { data } = await (supabase as any)
          .from("study_groups")
          .select("id, name, member_count")
          .eq("id", parsed.id)
          .maybeSingle();
        if (!alive) return;
        if (!data) {
          setGroupNameMissing(true);
          setLoading(false);
          return;
        }
        const g = data as { id: string; name: string; member_count?: number | null };
        setGroupName(g.name);
        // Membership check so a stray link doesn't open a group you're not in.
        const { data: membership } = await (supabase as any)
          .from("study_group_members")
          .select("group_id")
          .eq("group_id", parsed.id)
          .eq("user_id", user.id)
          .maybeSingle();
        setIsMember(Boolean(membership));
        // Count members gracefully; fall back to groups row.
        try {
          const { count } = await (supabase as any)
            .from("study_group_members")
            .select("user_id", { count: "exact", head: true })
            .eq("group_id", parsed.id);
          if (alive && typeof count === "number") setMemberCount(count);
          else if (alive) setMemberCount(typeof g.member_count === "number" ? g.member_count : null);
        } catch {
          if (alive) setMemberCount(typeof g.member_count === "number" ? g.member_count : null);
        }
        setLoading(false);
      } catch {
        if (alive) setLoading(false);
      }
    }
    load();
    return () => {
      alive = false;
    };
  }, [user?.id, thread]);

  // Keep a DM peer's presence honest while this thread stays open. The
  // realtime subscription in DirectChat listens on profiles, which
  // never delivers a non-discoverable peer's row; re-read the scoped
  // DM-peer view on a slow tick instead. DM threads only, never touch
  // group headers (groups show no presence line).
  useEffect(() => {
    if (!user || !parsed || parsed.kind !== "dm" || parsed.id === user.id) return;
    const peerId = parsed.id;
    const timer = setInterval(async () => {
      try {
        const scopedById = await fetchDmPeerProfiles([peerId]);
        const scoped = scopedById.get(peerId);
        if (!scoped) return;
        setPeerLabel(dmPeerLabel(scoped));
        setPeerUsername(scoped.username ?? undefined);
        setPeerAvatarUrl(scoped.avatar_url ?? null);
        setPeerLastSeenAt(scoped.last_seen_at ?? null);
      } catch {}
    }, 30000);
    return () => clearInterval(timer);
  }, [user?.id, thread]);

  async function joinGroup() {
    if (!user || !parsed || parsed.kind !== "group") return;
    setJoining(true);
    try {
      const { error } = await (supabase as any)
        .from("study_group_members")
        .insert({ group_id: parsed.id, user_id: user.id });
      if (error) throw error;
      setIsMember(true);
      toast.success("Joined the group.");
    } catch (e: any) {
      toast.error(e?.message || "Could not join the group.");
    } finally {
      setJoining(false);
    }
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <SiteHeader />
        <main className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
          <div className="rounded-3xl border border-border bg-card p-10 text-center">
            <h1 className="font-display text-3xl font-bold">Campus chats</h1>
            <p className="mt-3 text-sm text-foreground/60">
              Sign in to text discoverable students, join study groups and keep planning where to read.
            </p>
            <Link to="/auth" className="mt-6 inline-flex items-center gap-2 rounded-full bg-primary px-4 sm:px-6 py-3 text-sm font-bold text-primary-foreground">
              <LogIn className="h-4 w-4" /> Sign in
            </Link>
          </div>
        </main>
        <SiteFooter />
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] w-full min-w-0 max-w-full overflow-x-hidden bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl min-w-0 max-w-full px-2 pb-8 pt-2 sm:px-4">
        <div className="flex items-center gap-2 px-1 py-2">
          <Link
            to="/campus"
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted px-3.5 py-2 text-xs font-semibold text-foreground/85 hover:bg-secondary"
            aria-label="Back to Campus"
          >
            <ArrowLeft className="h-4 w-4" /> Campus
          </Link>
          <p className="min-w-0 flex-1 truncate text-xs text-foreground/50">
            {parsed?.kind === "group" ? (groupName ?? "Study group") : (parsed?.id === user.id ? "You · Notes to self" : peerLabel)}
          </p>
        </div>

        {loading ? (
          <div className="flex items-center gap-2 rounded-3xl border border-border bg-card p-8 text-sm text-foreground/60">
            <Loader2 className="h-4 w-4 animate-spin text-primary" /> Loading chat
          </div>
        ) : !parsed ? (
          <div className="rounded-3xl border border-border bg-card p-8 text-center">
            <p className="text-lg font-semibold">Chat not found</p>
            <p className="mt-2 text-sm text-foreground/55">That chat link looks wrong. Head back to Campus and pick a chat.</p>
          </div>
        ) : groupNameMissing ? (
          <div className="rounded-3xl border border-border bg-card p-8 text-center">
            <p className="text-lg font-semibold">Group not found</p>
            <p className="mt-2 text-sm text-foreground/55">This group was deleted or no longer exists.</p>
          </div>
        ) : parsed.kind === "dm" ? (
          <div className="h-[calc(100dvh-170px)] min-h-[min(420px,50dvh)] w-full min-w-0 max-w-full">
            <DirectChat
              key={parsed.id}
              userId={user.id}
              peerId={parsed.id}
              peerLabel={peerLabel}
              peerUsername={peerUsername}
              peerAvatarUrl={peerAvatarUrl}
              peerRole={parsed.id === user.id ? myRole : peerRole}
              peerLastSeenAt={peerLastSeenAt}
              senderName={senderName}
              fullScreen
              onClose={() => {}}
              onBack={() => {}}
            />
          </div>
        ) : !isMember ? (
          <div className="rounded-3xl border border-border bg-card p-8 text-center">
            <p className="text-lg font-semibold">{groupName ?? "Study group"}</p>
            <p className="mt-2 text-sm text-foreground/55">You're not in this group yet. Join to open the full-screen chat.</p>
            <button
              type="button"
              onClick={joinGroup}
              disabled={joining}
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-xs font-bold text-primary-foreground disabled:opacity-60"
            >
              {joining ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Join group
            </button>
          </div>
        ) : (
          <div className="h-[calc(100dvh-170px)] min-h-[min(420px,50dvh)] w-full min-w-0 max-w-full">
            <GroupChat
              key={parsed.id}
              groupId={parsed.id}
              groupName={groupName}
              userId={user.id}
              senderName={senderName}
              memberCount={memberCount}
              fullScreen
            />
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
