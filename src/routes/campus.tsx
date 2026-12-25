import { createFileRoute, Link, Outlet, useLocation, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { ProfileSheet } from "@/components/profile-sheet";
import {
  EMPTY_PROFILE,
  fetchStudyProfile,
  splitList,
  studyProfileSummary,
  type StudyProfile,
} from "@/lib/study-profile";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { pageMeta, canonical } from "@/lib/seo";
import { toast } from "sonner";
import { resolveAvatarUrls } from "@/lib/avatar";
import { RoleBadge } from "@/components/chat-ui";
import { isUserActive, presenceLabel } from "@/lib/presence";
import { fetchDmPeerProfiles } from "@/lib/dm-peer-profiles";
import { resolveRole } from "@/lib/roles";
import {
  BookOpen,
  ChevronDown,
  Clock,
  LogIn,
  LogOut,
  Loader2,
  MapPin,
  MessageCircle,
  MessagesSquare,
  Plus,
  Search,
  Settings2,
  Sparkles,
  Users,
} from "lucide-react";

export const Route = createFileRoute("/campus")({
  head: () => ({
    meta: pageMeta({
      title: "Campus chats and study groups | Augur.edu",
      description:
        "Message discoverable students, search by username, department or school, join study groups and keep the conversation going right in Augur.",
      path: "/campus",
    }),
    links: canonical("/campus"),
  }),
  component: CampusPage,
});

type Group = {
  id: string;
  created_by: string;
  name: string;
  school: string;
  department: string;
  level: string;
  topic: string;
  meeting_place: string;
  meeting_time: string;
  capacity: number;
  created_at?: string;
};

type PublicProfile = {
  id: string;
  display_name: string | null;
  username: string | null;
  avatar_url: string | null;
  last_seen_at?: string | null;
};

type Person = StudyProfile & {
  display_name: string | null;
  username: string | null;
  avatar_url: string | null;
  last_seen_at?: string | null;
};

type GroupMessage = {
  id: string;
  group_id: string;
  user_id: string;
  sender_name: string;
  body: string;
  image_url?: string | null;
  created_at: string;
};

type DirectMessage = {
  id: string;
  sender_id: string;
  recipient_id: string;
  sender_name: string;
  body: string;
  image_url?: string | null;
  created_at: string;
  read_at?: string | null;
};

type ChatEntry = {
  key: string;
  kind: "group" | "dm";
  id: string;
  title: string;
  username?: string | null;
  snippet: string;
  time: string | null;
  unread: number;
  subtitle?: string;
  memberCount?: number;
  capacity?: number;
  lastSeenAt?: string | null;
};

type Tab = "chats" | "groups" | "people" | "matches";
type ChatFilter = "all" | "unread" | "favourites" | "groups";

const TABS: { id: Tab; label: string; icon: typeof Users }[] = [
  { id: "chats", label: "Chats", icon: MessagesSquare },
  { id: "people", label: "People", icon: Users },
  { id: "groups", label: "Groups", icon: BookOpen },
  { id: "matches", label: "Matches", icon: Sparkles },
];

/**
 * Weighted match. Shared courses and overlapping free days matter most after
 * department and level, because those decide whether two students can really
 * sit down and read together.
 */
function matchDetail(me: StudyProfile, other: StudyProfile) {
  let s = 0;
  const reasons: string[] = [];

  const myCourses = splitList(me.courses);
  const theirCourses = splitList(other.courses);
  const sharedCourses = myCourses.filter((c) => theirCourses.includes(c));
  if (sharedCourses.length) {
    s += Math.min(30, sharedCourses.length * 12);
    reasons.push(`${sharedCourses.length} shared course${sharedCourses.length > 1 ? "s" : ""}: ${sharedCourses.slice(0, 4).join(", ")}`);
  }

  if (me.department && me.department === other.department) {
    s += 25;
    reasons.push("Same department");
  }
  if (me.level && me.level === other.level) {
    s += 15;
    reasons.push(`Both in ${other.level} level`);
  }
  if (me.school && other.school && me.school.toLowerCase() === other.school.toLowerCase()) {
    s += 15;
    reasons.push("Same school");
  }

  if (me.track && me.track === other.track) {
    s += 20;
    reasons.push(`Both ${other.track === "university" ? "university students" : other.track.toUpperCase() + " candidates"}`);
  }
  if (me.stream && me.stream === other.stream) {
    s += 10;
    reasons.push(`Same ${other.stream} stream`);
  }

  const myDays = splitList(me.days);
  const sharedDays = splitList(other.days).filter((d) => myDays.includes(d));
  if (sharedDays.length) {
    s += Math.min(10, sharedDays.length * 3);
    reasons.push(`Both free ${sharedDays.join(", ")}`);
  }

  if (me.campus_area && other.campus_area && me.campus_area.toLowerCase() === other.campus_area.toLowerCase()) {
    s += 8;
    reasons.push("Same campus area");
  }
  if (me.hostel && other.hostel && me.hostel.toLowerCase() === other.hostel.toLowerCase()) {
    s += 4;
    reasons.push("Stay in the same place");
  }
  if (me.study_style && me.study_style === other.study_style) {
    s += 3;
    reasons.push("Same study style");
  }
  if (me.goal && other.goal && me.goal.trim().toLowerCase() === other.goal.trim().toLowerCase()) {
    s += 5;
    reasons.push("Chasing the same goal");
  }

  return { score: Math.min(100, s), reasons, sharedCourses };
}

function ScoreRing({ score }: { score: number }) {
  const r = 18;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative h-12 w-12 shrink-0" title={`${score}% match`}>
      <svg viewBox="0 0 44 44" className="h-12 w-12 -rotate-90">
        <circle cx="22" cy="22" r={r} fill="none" strokeWidth="4" className="stroke-border" />
        <circle
          cx="22"
          cy="22"
          r={r}
          fill="none"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - score / 100)}
          className="stroke-primary transition-all duration-700"
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-[11px] font-bold text-primary">
        {score}%
      </span>
    </div>
  );
}

function CapacityBar({ count, capacity }: { count: number; capacity: number }) {
  const pct = capacity > 0 ? Math.min(100, Math.round((count / capacity) * 100)) : 0;
  const full = capacity > 0 && count >= capacity;
  return (
    <div className="mt-2 flex items-center gap-2">
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-border">
        <div
          className={`h-full rounded-full transition-all duration-500 ${full ? "bg-accent" : "bg-primary"}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className={`text-[10px] font-semibold ${full ? "text-accent" : "text-muted-foreground"}`}>
        {full ? "Full" : `${count}/${capacity}`}
      </span>
    </div>
  );
}

// Per-person hues for initials: one lightness family spread around
// the brand hues, so people stay distinct in light and dark alike
// without a separate campus-only palette.
function avatarColor(name: string) {
  const colors = ["oklch(0.62 0.15 285)", "oklch(0.62 0.14 210)", "oklch(0.62 0.15 330)", "oklch(0.68 0.15 30)", "oklch(0.62 0.12 160)", "oklch(0.68 0.14 90)", "oklch(0.58 0.16 260)", "oklch(0.65 0.15 25)"];
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return colors[hash % colors.length];
}

function initials(name: string) {
  return (name || "?")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("") || "?";
}

function formatListTime(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay) return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  if (d.getFullYear() === now.getFullYear()) return d.toLocaleDateString([], { month: "short", day: "numeric" });
  return d.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
}

function readSet(key: string): Set<string> {
  try {
    const raw = localStorage.getItem(key);
    return raw ? new Set(JSON.parse(raw) as string[]) : new Set();
  } catch {
    return new Set();
  }
}

function writeSet(key: string, values: Set<string>) {
  try {
    localStorage.setItem(key, JSON.stringify([...values]));
  } catch {
    // Local preferences are a convenience; a private browser can ignore them.
  }
}

function personLabel(p: Person) {
  return p.display_name || (p.username ? "@" + p.username : null) || p.department || p.school || "Campus student";
}

function personMeta(p: Person) {
  return [p.school, p.department, p.level && `${p.level} level`, p.campus_area].filter(Boolean).join(" · ");
}

function personSearchText(p: Person, isSelf = false) {
  return [
    isSelf ? "you me myself" : null,
    p.username && `@${p.username}`,
    p.username,
    p.display_name,
    p.department,
    p.school,
    p.campus_area,
    p.study_style,
    p.goal,
    p.courses,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function normalizeQuery(q: string) {
  return q.trim().replace(/^@/, "").toLowerCase();
}

function CampusPage() {
  const { user } = useAuth();
  const [me, setMe] = useState<StudyProfile>(EMPTY_PROFILE);
  const [myPublic, setMyPublic] = useState<PublicProfile | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [myGroups, setMyGroups] = useState<string[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [lastGroupMessage, setLastGroupMessage] = useState<Record<string, GroupMessage>>({});
  const [lastDirectMessage, setLastDirectMessage] = useState<Record<string, DirectMessage>>({});
  const [unreadDirect, setUnreadDirect] = useState<Record<string, number>>({});
  const [unreadGroups, setUnreadGroups] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [tab, setTab] = useState<Tab>("chats");
  const [chatQuery, setChatQuery] = useState("");
  const [chatFilter, setChatFilter] = useState<ChatFilter>("all");
  const [favourites, setFavourites] = useState<Set<string>>(() => readSet("auguredu_campus_favourites_v1"));
  const [pinned, setPinned] = useState<Set<string>>(() => readSet("auguredu_campus_pinned_v1"));
  const [muted, setMuted] = useState<Set<string>>(() => readSet("auguredu_campus_muted_v1"));
  const navigate = useNavigate();
  const location = useLocation();
  const isThread = location.pathname.startsWith("/campus/chat/");
  const [profileUserId, setProfileUserId] = useState<string | null>(null);
  // Presence labels re-derive every 30s so a peer whose heartbeat goes
  // stale flips to "Not active now" on screen without a reload.
  const [, setPresenceTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setPresenceTick((n) => n + 1), 30_000);
    return () => clearInterval(id);
  }, []);
  const [expandedMatch, setExpandedMatch] = useState<string | null>(null);
  const [groupQuery, setGroupQuery] = useState("");
  const [groupFilter, setGroupFilter] = useState<"all" | "joined" | "open">("all");
  const [newGroup, setNewGroup] = useState({
    name: "",
    topic: "",
    meeting_place: "",
    meeting_time: "",
    capacity: 10,
  });
  const searchRef = useRef<HTMLInputElement | null>(null);
  const [profileHits, setProfileHits] = useState<Person[]>([]);
  // Raw avatar_url values are usually private-bucket paths — resolve them
  // in ONE batch call so row/member photos actually load (raw paths 404).
  const [resolvedAvatars, setResolvedAvatars] = useState<Record<string, string>>({});
  const [brokenAvatars, setBrokenAvatars] = useState<Record<string, boolean>>({});
  const [addToGroupId, setAddToGroupId] = useState<string | null>(null);
  const [groupPickerId, setGroupPickerId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const [{ data: studyRows }, { data: groupRows }, { data: memberRows }, { data: myStudyRow }] = await Promise.all([
      supabase.from("study_profiles").select("*").eq("discoverable", true).limit(300),
      supabase.from("study_groups").select("*, member_count").order("created_at", { ascending: false }).limit(100),
      supabase.from("study_group_members").select("group_id, user_id").eq("user_id", user.id),
      supabase.from("study_profiles").select("*").eq("user_id", user.id).maybeSingle(),
    ]);

    // Include your own row so you can find/search yourself in People.
    const allRows = ((studyRows ?? []) as any[]);
    const peerRows = allRows.filter((p) => p.user_id !== user.id);
    const selfRow = myStudyRow ?? allRows.find((p) => p.user_id === user.id) ?? null;
    const personRows = selfRow ? [selfRow, ...peerRows] : peerRows;
    const mineId = (memberRows ?? []).map((m: any) => m.group_id as string);
    const ids = [user.id, ...personRows.map((p) => p.user_id as string)];
    const { data: publicRows } = await supabase
      .from("profiles")
      .select("id, display_name, username, avatar_url, last_seen_at")
      .in("id", ids)
      .limit(301);
    const publicById = new Map<string, PublicProfile>();
    for (const row of ((publicRows ?? []) as any[])) publicById.set(row.id, row);

    setMyPublic(publicById.get(user.id) ?? null);
    // Self must always be findable as (You) even without a study-profile row:
    // synthesise a row from profiles so searching "you" / your @username works.
    let mergedRows: any[] = [...personRows];
    if (!mergedRows.some((r) => r.user_id === user.id)) {
      mergedRows = [{ ...(EMPTY_PROFILE as any), user_id: user.id }, ...mergedRows];
    }
    let mergedPeople: Person[] = mergedRows.map((r) => ({
      ...(r as any),
      ...(publicById.get(r.user_id) ?? { display_name: null, username: null, avatar_url: null }),
    }));
    // DM peers must stay visible even if they are not discoverable.
    // (Direct messages are fetched below, so fetch their profiles now.)
    const { data: earlyDMs } = await (supabase as any)
      .from("direct_messages")
      .select("sender_id, recipient_id")
      .or(`sender_id.eq.${user.id},recipient_id.eq.${user.id}`)
      .limit(1000);
    const dmPeerIds = [...new Set(((earlyDMs ?? []) as any[]).map((m: any) => (m.sender_id === user.id ? m.recipient_id : m.sender_id)))].filter((id) => id !== user.id);
    const missingPeerIds = dmPeerIds.filter((id) => !mergedPeople.some((pp) => pp.user_id === id));
    if (missingPeerIds.length) {
      const { data: peerStudy } = await (supabase as any).from("study_profiles").select("*").in("user_id", missingPeerIds);
      const { data: peerPublic } = await supabase.from("profiles").select("id, display_name, username, avatar_url, last_seen_at").in("id", [...missingPeerIds, ...mergedPeople.map((pp) => pp.user_id)].filter(Boolean).slice(0, 301));
      const peerPublicById = new Map<string, PublicProfile>();
      for (const row of ((peerPublic ?? []) as any[])) { peerPublicById.set(row.id, row); publicById.set(row.id, row); }
      // Scoped DM-peer read (Debola chose "Show their name + online in
      // DM"): a missing peer who is not discoverable cannot be read
      // from profiles at all, so read the dm_peer_profiles view, which
      // returns header columns only for people this caller already
      // DMs with. This stays inside the DM-peer merge only -- People
      // search below still queries profiles alone.
      const dmPeerById = await fetchDmPeerProfiles(missingPeerIds);
      for (const pid of missingPeerIds) {
        const scoped = dmPeerById.get(pid);
        if (scoped) { peerPublicById.set(pid, scoped as PublicProfile); publicById.set(pid, scoped as PublicProfile); }
      }
      const peerStudyById = new Map<string, any>();
      for (const row of ((peerStudy ?? []) as any[])) peerStudyById.set(row.user_id, row);
      for (const pid of missingPeerIds) {
        const study = peerStudyById.get(pid) ?? { ...(EMPTY_PROFILE as any), user_id: pid };
        mergedPeople.push({ ...(study as any), ...(peerPublicById.get(pid) ?? publicById.get(pid) ?? { display_name: null, username: null, avatar_url: null }) } as Person);
      }
    }
    // Self first so (You) always tops People + search results.
    mergedPeople.sort((a, b) => Number(b.user_id === user.id) - Number(a.user_id === user.id));
    setPeople(mergedPeople);
    setGroups((groupRows ?? []) as any[]);
    setMyGroups(mineId);
    const tally: Record<string, number> = {};
    for (const g of ((groupRows ?? []) as any[])) tally[g.id] = Number(g.member_count) || 0;
    setCounts(tally);

    // WhatsApp-style rows need the newest group and DM message for each chat.
    if (mineId.length) {
      const { data: groupMessages } = await (supabase as any)
        .from("study_group_messages")
        .select("*")
        .in("group_id", mineId)
        .order("created_at", { ascending: false })
        .limit(1000);
      const byGroup: Record<string, GroupMessage> = {};
      for (const m of ((groupMessages ?? []) as any[])) {
        if (!byGroup[m.group_id]) byGroup[m.group_id] = m as GroupMessage;
      }
      setLastGroupMessage(byGroup);
    } else {
      setLastGroupMessage({});
    }

    const { data: directRows } = await supabase
      .from("direct_messages")
      .select("*")
      .or(`sender_id.eq.${user.id},recipient_id.eq.${user.id}`)
      .order("created_at", { ascending: false })
      .limit(1000);
    const lastByPeer: Record<string, DirectMessage> = {};
    const unreadByPeer: Record<string, number> = {};
    for (const raw of ((directRows ?? []) as any[])) {
      const m = raw as DirectMessage;
      const peerId = m.sender_id === user.id ? m.recipient_id : m.sender_id;
      if (!lastByPeer[peerId]) lastByPeer[peerId] = m;
      // Self-DM never counts as unread (notes to self).
      if (m.recipient_id === user.id && peerId !== user.id && !m.read_at) unreadByPeer[peerId] = (unreadByPeer[peerId] ?? 0) + 1;
    }
    setLastDirectMessage(lastByPeer);
    setUnreadDirect(unreadByPeer);

    const { data: chatNotifications } = await (supabase as any)
      .from("notifications")
      .select("title, href, read_at")
      .eq("user_id", user.id)
      .eq("kind", "chat")
      .is("read_at", null)
      .order("created_at", { ascending: false })
      .limit(200);
    const groupUnread: Record<string, number> = {};
    const joined = ((groupRows ?? []) as any[]).filter((g) => mineId.includes(g.id));
    const joinedIds = new Set(joined.map((g) => g.id));
    for (const n of ((chatNotifications ?? []) as any[])) {
      // Match by the deep-link group id first: new rows carry
      // href /campus/chat/group-<id> while their title is
      // "New message in <group>", so the old title-equality match
      // never fired and groups kept showing unread after opening.
      // Legacy rows without a group href fall back to the group
      // name carried in (or equal to) the title.
      const href: string = typeof n.href === "string" ? n.href : "";
      const fromHref = href.match(/group-([a-f0-9-]+)/i)?.[1];
      let match = fromHref ? joined.find((g) => g.id === fromHref) : undefined;
      if (!match && !fromHref) {
        const title: string = typeof n.title === "string" ? n.title : "";
        const inGroup = title.match(/^new message in (.+)$/i)?.[1]?.trim();
        match = joined.find((g) => g.name === (inGroup ?? title.trim()));
      }
      if (match && joinedIds.has(match.id)) groupUnread[match.id] = (groupUnread[match.id] ?? 0) + 1;
    }
    setUnreadGroups(groupUnread);
    setLoading(false);
  }, [user?.id]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    let alive = true;
    const values = [...people, ...profileHits].map((pp) => pp.avatar_url).filter(Boolean) as string[];
    if (!values.length) { setResolvedAvatars({}); return; }
    resolveAvatarUrls(values).then((map) => {
      if (!alive) return;
      const byUser: Record<string, string> = {};
      for (const pp of [...people, ...profileHits]) {
        if (pp.avatar_url && map.has(pp.avatar_url)) byUser[pp.user_id] = map.get(pp.avatar_url) as string;
      }
      setResolvedAvatars(byUser);
    }).catch(() => {});
    return () => { alive = false; };
  }, [people, profileHits]);

  useEffect(() => {
    if (!user) return;
    const onStorage = () => {
      fetchStudyProfile(user.id).then((p) => p && setMe(p));
    };
    onStorage();
    window.addEventListener("focus", onStorage);
    return () => window.removeEventListener("focus", onStorage);
  }, [user?.id]);

  // Deep-link compat: legacy /campus#chat-dm-<peerId> and
  // /campus#chat-group-<groupId> now open the full-screen thread page.
  useEffect(() => {
    function applyHash() {
      const h = window.location.hash || "";
      const dm = h.match(/#chat-dm-([a-f0-9-]+)/i);
      const grp = h.match(/#chat-group-([a-f0-9-]+)/i);
      if (dm) {
        navigate({ to: "/campus/chat/$thread", params: { thread: `dm-${dm[1]}` }, replace: true });
      } else if (grp) {
        navigate({ to: "/campus/chat/$thread", params: { thread: `group-${grp[1]}` }, replace: true });
      }
    }
    applyHash();
    window.addEventListener("hashchange", applyHash);
    return () => window.removeEventListener("hashchange", applyHash);
  }, [navigate]);

  // Realtime: new DMs / group messages / notifications refresh the list live.
  useEffect(() => {
    if (!user) return;
    let timer: any = null;
    const schedule = () => {
      if (timer) return;
      timer = setTimeout(() => { timer = null; load(); }, 500);
    };
    const channel = (supabase as any)
      .channel(`campus-live-${user.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "direct_messages", filter: `recipient_id=eq.${user.id}` }, schedule)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "direct_messages", filter: `sender_id=eq.${user.id}` }, schedule)
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` }, schedule)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "profiles" }, schedule)
      .subscribe();
    return () => { supabase.removeChannel(channel); if (timer) clearTimeout(timer); };
  }, [user?.id, load]);

  useEffect(() => {
    writeSet("auguredu_campus_favourites_v1", favourites);
  }, [favourites]);
  useEffect(() => {
    writeSet("auguredu_campus_pinned_v1", pinned);
  }, [pinned]);
  useEffect(() => {
    writeSet("auguredu_campus_muted_v1", muted);
  }, [muted]);

  const matches = useMemo(() => {
    if (!me.school && !me.department) return [];
    return people
      .filter((p) => p.user_id !== user?.id)
      .map((p) => ({ p, ...matchDetail(me, p) }))
      .filter((m) => m.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 12);
  }, [people, me, user?.id]);

  const joinedGroups = useMemo(
    () => groups.filter((g) => myGroups.includes(g.id)),
    [groups, myGroups],
  );

  const openSeats = useMemo(
    () => groups.reduce((acc, g) => acc + Math.max(0, (g.capacity || 0) - (counts[g.id] ?? 0)), 0),
    [groups, counts],
  );

  const filteredGroups = useMemo(() => {
    const q = groupQuery.trim().toLowerCase();
    return groups.filter((g) => {
      if (groupFilter === "joined" && !myGroups.includes(g.id)) return false;
      if (groupFilter === "open" && (g.capacity || 0) - (counts[g.id] ?? 0) <= 0) return false;
      if (!q) return true;
      const hay = [g.name, g.topic, g.school, g.department].filter(Boolean).join(" ").toLowerCase();
      return hay.includes(q);
    });
  }, [groups, groupQuery, groupFilter, myGroups, counts]);

  const senderName = myPublic?.display_name || myPublic?.username || user?.email?.split("@")[0] || "Student";

  const chatEntries = useMemo<ChatEntry[]>(() => {
    const groupEntries: ChatEntry[] = joinedGroups.map((g) => {
      const last = lastGroupMessage[g.id];
      return {
        key: `group-${g.id}`,
        kind: "group",
        id: g.id,
        title: g.name,
        snippet: last ? `${last.sender_name}: ${last.body || "[Photo]"}` : g.topic || "No messages yet",
        time: last?.created_at ?? null,
        unread: unreadGroups[g.id] ?? 0,
        subtitle: [g.school, g.department, g.meeting_time].filter(Boolean).join(" · ") || undefined,
        memberCount: counts[g.id] ?? 0,
        capacity: g.capacity,
      };
    });

    // Self chat (notes to self): your own thread is included so you can text yourself.
    const dmEntries: ChatEntry[] = people.map((p) => {
      const last = lastDirectMessage[p.user_id];
      return {
        key: `dm-${p.user_id}`,
        kind: "dm",
        id: p.user_id,
        title: p.user_id === user?.id ? "You" : personLabel(p),
        username: p.username,
        snippet: last
          ? `${last.sender_id === user?.id ? "You" : last.sender_name || personLabel(p)}: ${last.body || "[Photo]"}`
          : "Say hello — no messages yet",
        time: last?.created_at ?? null,
        unread: unreadDirect[p.user_id] ?? 0,
        lastSeenAt: p.last_seen_at ?? null,
        subtitle: personMeta(p) || undefined,
      };
    });

    return [...groupEntries, ...dmEntries];
  }, [joinedGroups, lastGroupMessage, unreadGroups, people, lastDirectMessage, user?.id, unreadDirect, counts]);

  const filteredChatEntries = useMemo(() => {
    const q = normalizeQuery(chatQuery);
    const visible = chatEntries.filter((e) => {
      if (chatFilter === "unread" && e.unread <= 0) return false;
      if (chatFilter === "favourites" && !favourites.has(e.key)) return false;
      if (chatFilter === "groups" && e.kind !== "group") return false;
      if (!q) return true;
      return [e.title, e.username && `@${e.username}`, e.username, e.snippet, e.subtitle]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
    return visible.sort((a, b) => {
      const pinnedDiff = Number(pinned.has(b.key)) - Number(pinned.has(a.key));
      if (pinnedDiff) return pinnedDiff;
      const aTime = a.time ? new Date(a.time).getTime() : 0;
      const bTime = b.time ? new Date(b.time).getTime() : 0;
      return bTime - aTime;
    });
  }, [chatEntries, chatFilter, chatQuery, favourites, pinned]);

  // Username-first fallback: query profiles directly so @username works even
  // when a person has no discoverable study-profile row (the old search only
  // looked at study_profiles, so most @username searches found nothing).
  useEffect(() => {
    const q = normalizeQuery(chatQuery);
    if (q.length < 2 || !user) { setProfileHits([]); return; }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const { data: hits } = await (supabase as any)
          .from("profiles")
          .select("id, display_name, username, avatar_url, last_seen_at")
          .or(`username.ilike.%${q}%,display_name.ilike.%${q}%`)
          .limit(20);
        const rows = (hits ?? []) as any[];
        const hitIds = rows.map((r) => r.id).filter(Boolean);
        if (!hitIds.length) { if (!cancelled) setProfileHits([]); return; }
        const { data: studies } = await (supabase as any).from("study_profiles").select("*").in("user_id", hitIds);
        const studyById = new Map<string, any>();
        for (const r of ((studies ?? []) as any[])) studyById.set(r.user_id, r);
        const synthesized: Person[] = rows.map((r) => ({
          ...((studyById.get(r.id) ?? { ...(EMPTY_PROFILE as any), user_id: r.id }) as any),
          id: r.id,
          display_name: r.display_name,
          username: r.username,
          avatar_url: r.avatar_url,
          last_seen_at: r.last_seen_at ?? null,
        } as Person));
        if (!cancelled) setProfileHits(synthesized);
      } catch {}
    }, 250);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [chatQuery, user?.id]);

  const peopleSearchMatches = useMemo(() => {
    const q = normalizeQuery(chatQuery);
    // Merge canonical people list with direct profiles hits (username search).
    const byId = new Map<string, Person>();
    for (const p of profileHits) if (!byId.has(p.user_id)) byId.set(p.user_id, p);
    for (const p of people) {
      const existing = byId.get(p.user_id);
      byId.set(p.user_id, existing ? { ...existing, ...p } as Person : p);
    }
    const all = [...byId.values()];
    const filtered = !q ? all : all.filter((p) => personSearchText(p, p.user_id === user?.id).includes(q));
    // Exact @username first, then current user (You), then everyone else.
    if (!q) return [...all].sort((a, b) => Number(b.user_id === user?.id) - Number(a.user_id === user?.id));
    return filtered.sort((a, b) => {
      const exactA = a.username && normalizeQuery(a.username) === q ? 0 : 1;
      const exactB = b.username && normalizeQuery(b.username) === q ? 0 : 1;
      if (exactA !== exactB) return exactA - exactB;
      const selfA = a.user_id === user?.id ? 0 : 1;
      const selfB = b.user_id === user?.id ? 0 : 1;
      return selfA - selfB;
    });
  }, [people, profileHits, chatQuery, user?.id]);

  const totalUnread = chatEntries.reduce((sum, e) => sum + e.unread, 0);
  const activePeopleCount = people.filter((pp) => pp.user_id !== user?.id && isUserActive(pp.last_seen_at)).length;
  // Debola's account shows Creator everywhere; others resolve their own badge.
  const myRole = resolveRole({ email: user?.email, subscriptionTier: (myPublic as any)?.subscription_tier });

  function openThread(kind: "dm" | "group", id: string) {
    navigate({ to: "/campus/chat/$thread", params: { thread: `${kind}-${id}` } });
  }

  function openEntry(entry: ChatEntry) {
    openThread(entry.kind, entry.id);
  }

  function toggleSet(setter: React.Dispatch<React.SetStateAction<Set<string>>>, value: string) {
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      return next;
    });
  }

  async function createGroup() {
    if (!user) return toast.error("Sign in to create a group.");
    if (!newGroup.name.trim()) return toast.error("Give the group a name.");
    setCreating(true);
    const { data, error } = await supabase
      .from("study_groups")
      .insert({
        ...newGroup,
        created_by: user.id,
        school: me.school,
        department: me.department,
        level: me.level,
      } as any)
      .select()
      .maybeSingle();
    if (!error && data) {
      await supabase.from("study_group_members").insert({ group_id: (data as any).id, user_id: user.id } as any);
    }
    setCreating(false);
    if (error) return toast.error(error.message);
    setNewGroup({ name: "", topic: "", meeting_place: "", meeting_time: "", capacity: 10 });
    setShowCreate(false);
    toast.success("Study group created.");
    load();
  }

  async function toggleGroup(id: string, joined: boolean) {
    if (!user) return toast.error("Sign in to join a group.");
    setCounts((prev) => ({ ...prev, [id]: Math.max(0, (prev[id] ?? 0) + (joined ? -1 : 1)) }));
    setMyGroups((prev) => (joined ? prev.filter((g) => g !== id) : [...prev, id]));
    const { error } = joined
      ? await supabase.from("study_group_members").delete().eq("group_id", id).eq("user_id", user.id)
      : await supabase.from("study_group_members").insert({ group_id: id, user_id: user.id } as any);
    if (error) {
      toast.error(error.message);
      load();
      return;
    }
    toast.success(joined ? "Left the group." : "Joined the group.");
    if (!joined) {
      openThread("group", id);
    }
    load();
  }

  async function addPersonToGroup(groupId: string, personUserId: string) {
    if (!user) return toast.error("Sign in to add people.");
    const { error } = await supabase.from("study_group_members").insert({ group_id: groupId, user_id: personUserId } as any);
    if (error) {
      // Already a member counts as done.
      if (/duplicate|already|violates/i.test(error.message)) { toast.success("Already in that group."); return; }
      return toast.error(error.message);
    }
    toast.success("Added to group.");
    setAddToGroupId(null);
    setGroupPickerId(null);
    load();
  }

  const summary = studyProfileSummary(me);
  const chatFilters: { id: ChatFilter; label: string }[] = [
    { id: "all", label: "All chats" },
    { id: "unread", label: `Unread${totalUnread ? ` · ${totalUnread}` : ""}` },
    { id: "groups", label: "Groups" },
    // No top "People" pill (21 Dec, Debola: "remove the top people
    // icon leave the one at the button"): it only filtered this list
    // to DMs. The bottom People tab is the people directory and
    // stays; DMs remain under All chats and via People -> Message.
  ];

  if (isThread) return <Outlet />;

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
      <main className="mx-auto w-full max-w-7xl min-w-0 max-w-full px-3 pb-28 pt-4 sm:px-6">
        <div className="flex items-center justify-between gap-3 px-1 py-2">
          <div>
            <h1 className="font-display text-[34px] font-bold leading-none tracking-tight">Campus</h1>
            <p className="mt-1 text-xs text-foreground/50">{activePeopleCount} {activePeopleCount === 1 ? "person" : "people"} active now for a study session</p>
          </div>

        </div>

        <div className="mt-3 flex items-center gap-3 rounded-full bg-muted px-4 py-1.5 shadow-inner">
          <Search className="h-5 w-5 shrink-0 text-muted-foreground" />
          <input aria-label="Search people and groups"
            ref={searchRef}
            value={chatQuery}
            onChange={(e) => setChatQuery(e.target.value)}
            placeholder="Search @username, name, group…"
            className="min-w-0 w-full flex-1 bg-transparent py-2 text-[15px] text-foreground outline-none placeholder:text-muted-foreground"
          />
          {chatQuery && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setChatQuery("")}
              className="augur-dissolve-in rounded-full px-2 py-1 text-xs font-semibold text-muted-foreground hover:bg-muted"
            >
              Clear
            </button>
          )}
        </div>

        {myPublic && !myPublic.username && !loading && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-primary/40 bg-primary/10 px-4 py-3">
            <p className="text-sm text-foreground/85">Set your @username so others can find and add you.</p>
            <Link to="/profile" className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-bold text-primary-foreground hover:bg-primary/90">
              Set your @username
            </Link>
          </div>
        )}

        {loading ? (
          <div className="mt-8 flex items-center gap-2 rounded-3xl border border-border bg-card p-10 text-sm text-foreground/60">
            <Loader2 className="h-4 w-4 animate-spin text-primary" /> Loading your campus
          </div>
        ) : (
          <>
            <div className="mt-4 flex w-full max-w-full gap-2 overflow-x-auto pb-1">
              {chatFilters.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setChatFilter(f.id)}
                  className={`shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition-colors ${
                    chatFilter === f.id
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-muted text-muted-foreground hover:border-primary/50 hover:text-foreground"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {tab === "chats" && (
              <section className="relative mt-4">
                <div className="overflow-hidden rounded-[28px] border border-border bg-card">
                  {filteredChatEntries.length === 0 ? (
                    <div className="p-8 text-center">
                      <MessageCircle className="mx-auto h-8 w-8 text-primary" />
                      <p className="mt-3 text-sm font-semibold">No chats found</p>
                      <p className="mt-1 text-xs text-foreground/55">Search a group, department or @username — or open People to text anyone.</p>
                      <button
                        type="button"
                        onClick={() => setTab("people")}
                        className="mt-4 rounded-full bg-primary px-5 py-2.5 text-xs font-bold text-primary-foreground"
                      >
                        Find people
                      </button>
                    </div>
                  ) : (
                    <ul className="divide-y divide-border">
                      {filteredChatEntries.map((entry) => {
                        const threadParam = `${entry.kind}-${entry.id}`;
                        return (
                          <li key={entry.key} className="flex items-start gap-3 px-3 py-3">
                            <button
                              type="button"
                              aria-label={entry.kind === "dm" ? `Open chat with ${entry.title}` : `Open ${entry.title}`}
                              onClick={() => openThread(entry.kind, entry.id)}
                              className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full text-sm font-bold text-foreground"
                              style={{ background: avatarColor(entry.title) }}
                            >
                              {initials(entry.title)}
                              {entry.kind === "dm" && resolvedAvatars[entry.id] && !brokenAvatars[entry.id] ? (
                                <img
                                  src={resolvedAvatars[entry.id]}
                                  alt=""
                                  className="absolute inset-0 h-full w-full object-cover"
                                  loading="lazy"
                                  decoding="async"
                                  onError={() => setBrokenAvatars((b) => ({ ...b, [entry.id]: true }))}
                                />
                              ) : null}
                              {entry.kind === "group" && <span className="absolute inset-0 rounded-full ring-2 ring-primary/35" />}
                            </button>
                            <Link
                              to="/campus/chat/$thread"
                              params={{ thread: threadParam }}
                              className="flex min-w-0 flex-1 items-start gap-3 text-left transition-colors hover:bg-muted"
                              aria-label={`Open chat with ${entry.title}`}
                            >
                              <span className="min-w-0 flex-1">
                                <span className="flex items-start justify-between gap-3">
                                  <span className="flex min-w-0 items-center gap-2">
                                    <span className="truncate text-[16px] font-semibold text-foreground">{entry.title}</span>
                                    {entry.kind === "dm" && entry.id === user?.id ? <RoleBadge role={myRole} /> : null}
                                  </span>
                                  <span className={`shrink-0 text-xs ${entry.unread ? "font-bold text-primary" : "text-muted-foreground"}`}>
                                    {formatListTime(entry.time)}
                                  </span>
                                </span>
                                <span className="mt-0.5 block truncate text-sm text-muted-foreground">{entry.snippet}</span>
                                {entry.kind === "dm" && (
                                  <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                                    <span className={`inline-block h-2 w-2 rounded-full ${isUserActive(entry.lastSeenAt) ? "bg-green-500" : "bg-muted-foreground/50"}`} />
                                    {presenceLabel(entry.lastSeenAt)}
                                  </span>
                                )}
                              </span>
                              {entry.unread > 0 && (
                                <span className="mt-1 shrink-0 rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold text-primary-foreground">
                                  {entry.unread > 99 ? "99+" : entry.unread}
                                </span>
                              )}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

              </section>
            )}

            {tab === "people" && (
              <section className="mt-4 overflow-hidden rounded-[28px] border border-border bg-card">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-4">
                  <div>
                    <h2 className="font-display text-xl font-bold break-words">People on campus</h2>
                    <p className="mt-0.5 text-xs text-foreground/50">Search @username, name, department or school, then text them here.</p>
                  </div>
                  <span className="shrink-0 whitespace-nowrap rounded-full bg-muted px-3 py-1.5 text-xs font-semibold text-foreground/70">{peopleSearchMatches.length} people</span>
                </div>
                {peopleSearchMatches.length === 0 ? (
                  <div className="p-8 text-center text-sm text-foreground/55">
                    <Users className="mx-auto h-7 w-7 text-primary" />
                    <p className="mt-3 font-semibold">No one matches that search yet.</p>
                    <p className="mt-1 text-xs">Try a username without the @, or search by department and school.</p>
                  </div>
                ) : (
                  <ul className="divide-y divide-border">
                    {peopleSearchMatches.map((person) => (
                      <li key={person.user_id} className="flex min-w-0 flex-wrap items-center gap-3 px-4 py-3" style={{ overflowWrap: "break-word" }}>
                        <span
                          className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full text-sm font-bold text-foreground"
                          style={{ background: avatarColor(personLabel(person)) }}
                        >
                          {initials(personLabel(person))}
                          {resolvedAvatars[person.user_id] && !brokenAvatars[person.user_id] ? (
                            <img
                              src={resolvedAvatars[person.user_id]}
                              alt=""
                              className="absolute inset-0 h-full w-full object-cover"
                              loading="lazy"
                              decoding="async"
                              onError={() => setBrokenAvatars((b) => ({ ...b, [person.user_id]: true }))}
                            />
                          ) : null}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2 text-[15px] font-semibold text-foreground">
                            <span className="truncate">{personLabel(person)}{person.user_id === user?.id ? " (You)" : ""}</span>
                            {person.user_id === user?.id ? <RoleBadge role={myRole} /> : null}
                          </span>
                          <span className="block truncate text-xs text-primary" title={person.username ? `@${person.username}` : "No username set"}>{person.username ? `@${person.username}` : "No username set"}</span>
                          <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                            <span className={`inline-block h-2 w-2 rounded-full ${isUserActive(person.last_seen_at) ? "bg-green-500" : "bg-muted-foreground/50"}`} />
                            {presenceLabel(person.last_seen_at)}
                          </span>
                          <span className="mt-0.5 block truncate text-xs text-muted-foreground">{personMeta(person) || "Discoverable on campus"}</span>
                          {(person.study_style || person.goal) && (
                            <span className="mt-0.5 block truncate text-[11px] text-foreground/45">
                              {[person.study_style, person.goal].filter(Boolean).join(" · ")}
                            </span>
                          )}
                        </span>
                        {person.user_id === user?.id ? (
                          <div className="flex min-w-0 basis-full flex-wrap gap-1.5 sm:basis-auto">
                            <Link
                              to="/profile"
                              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-muted px-4 py-2 text-xs font-bold text-foreground hover:bg-secondary"
                            >
                              <Sparkles className="h-3.5 w-3.5" /> View profile
                            </Link>
                            <button
                              type="button"
                              onClick={() => openThread("dm", person.user_id)}
                              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-bold text-primary-foreground hover:bg-primary/90"
                            >
                              <MessageCircle className="h-3.5 w-3.5" /> Text yourself
                            </button>
                          </div>
                        ) : (
                          <div className="flex min-w-0 basis-full flex-col items-stretch gap-1.5 sm:basis-auto sm:items-end">
                            <div className="flex min-w-0 flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() => setProfileUserId(person.user_id)}
                                className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-2 text-xs font-bold text-foreground hover:bg-secondary"
                              >
                                <Sparkles className="h-3.5 w-3.5" /> View profile
                              </button>
                              <button
                                type="button"
                                onClick={() => setAddToGroupId(addToGroupId === person.user_id ? null : person.user_id)}
                                className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3 py-2 text-xs font-bold text-primary hover:bg-primary/20"
                              >
                                <Users className="h-3.5 w-3.5" /> Add to group
                              </button>
                              <button
                                type="button"
                                onClick={() => openThread("dm", person.user_id)}
                                className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-bold text-primary-foreground hover:bg-primary/90"
                              >
                                <MessageCircle className="h-3.5 w-3.5" /> Message
                              </button>
                            </div>
                            {addToGroupId === person.user_id && (
                              <div className="w-56 overflow-hidden rounded-2xl border border-border bg-muted p-2 shadow-xl">
                                {joinedGroups.length === 0 ? (
                                  <p className="px-2 py-2 text-[11px] text-foreground/55">Join or create a group first, then add {person.username ? `@${person.username}` : "them"} there.</p>
                                ) : (
                                  joinedGroups.map((g) => (
                                    <button
                                      key={g.id}
                                      type="button"
                                      onClick={() => addPersonToGroup(g.id, person.user_id)}
                                      className="block w-full truncate rounded-xl px-3 py-2 text-left text-xs font-semibold text-foreground hover:bg-muted"
                                    >
                                      {g.name}
                                    </button>
                                  ))
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            {tab === "groups" && (
              <section className="mt-4 rounded-[28px] border border-border bg-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="inline-flex items-center gap-2 font-display text-xl font-bold"><Users className="h-5 w-5 text-primary" /> Study groups</h2>
                  <button
                    type="button"
                    onClick={() => setShowCreate(true)}
                    className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-xs font-bold text-primary-foreground"
                  >
                    <Plus className="h-3.5 w-3.5" /> New group
                  </button>
                </div>
                <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/45" />
                    <input aria-label="Search groups"
                      value={groupQuery}
                      onChange={(e) => setGroupQuery(e.target.value)}
                      placeholder="Search by name, topic, school or department"
                      className="w-full rounded-full border border-border bg-muted py-2.5 pl-9 pr-4 text-sm text-foreground outline-none placeholder:text-foreground/40 focus:border-primary"
                    />
                  </div>
                  <div className="flex gap-1.5">
                    {(["all", "joined", "open"] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setGroupFilter(f)}
                        className={`rounded-full border px-3 py-1.5 text-xs font-semibold capitalize ${groupFilter === f ? "border-primary bg-primary/15 text-primary" : "border-border text-foreground/60 hover:border-primary/50"}`}
                      >
                        {f === "open" ? "Open seats" : f}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {filteredGroups.length === 0 && (
                    <p className="text-sm text-foreground/55 sm:col-span-2">
                      {groups.length === 0 ? "No groups yet, be the first to start one." : "No groups match your search."}
                    </p>
                  )}
                  {filteredGroups.map((g) => {
                    const joined = myGroups.includes(g.id);
                    const count = counts[g.id] ?? 0;
                    return (
                      <div key={g.id} className="flex flex-col rounded-2xl border border-border bg-card p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-sm font-semibold text-foreground">{g.name}</h3>
                          {joined && <span className="rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">Joined</span>}
                        </div>
                        {g.topic && <p className="mt-1 text-xs text-foreground/55">{g.topic}</p>}
                        <p className="mt-1.5 text-[11px] text-foreground/45">{[g.school, g.department, g.level && `${g.level} level`].filter(Boolean).join(" · ")}</p>
                        <p className="mt-1.5 flex flex-wrap gap-3 text-[11px] text-foreground/50">
                          {g.meeting_place && <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" /> {g.meeting_place}</span>}
                          {g.meeting_time && <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" /> {g.meeting_time}</span>}
                        </p>
                        <CapacityBar count={count} capacity={g.capacity || 0} />
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <button
                            onClick={() => toggleGroup(g.id, joined)}
                            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold ${joined ? "border border-border text-foreground/70 hover:bg-muted" : "bg-primary text-primary-foreground hover:bg-primary/90"}`}
                          >
                            {joined ? <LogOut className="h-3 w-3" /> : <LogIn className="h-3 w-3" />}
                            {joined ? "Leave group" : "Join group"}
                          </button>
                          {joined && (
                            <>
                              <button
                                onClick={() => setGroupPickerId(groupPickerId === g.id ? null : g.id)}
                                className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-foreground/80 hover:bg-muted"
                              >
                                <Users className="h-3 w-3" /> Add people
                              </button>
                              <button
                                onClick={() => openThread("group", g.id)}
                                className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary"
                              >
                              <MessagesSquare className="h-3 w-3" /> Open chat
                              </button>
                            </>
                          )}
                        </div>
                        {joined && groupPickerId === g.id && (
                          <div className="mt-3 rounded-2xl border border-border bg-muted p-3">
                            <p className="text-[11px] font-semibold text-foreground/70">Add by @username — type in the top search, then tap Add.</p>
                            <div className="mt-2 max-h-52 overflow-y-auto">
                              {peopleSearchMatches.filter((pp) => pp.user_id !== user?.id).slice(0, 6).map((pp) => (
                                <div key={pp.user_id} className="flex items-center justify-between gap-2 rounded-xl px-2 py-2 hover:bg-muted">
                                  <span className="min-w-0 truncate text-xs text-foreground/85">{personLabel(pp)}{pp.username ? ` · @${pp.username}` : ""}</span>
                                  <button
                                    type="button"
                                    onClick={() => addPersonToGroup(g.id, pp.user_id)}
                                    className="shrink-0 rounded-full bg-primary px-3 py-1 text-[11px] font-bold text-primary-foreground"
                                  >
                                    Add
                                  </button>
                                </div>
                              ))}
                              {peopleSearchMatches.length === 0 && <p className="px-2 py-2 text-[11px] text-foreground/50">No one matches — try an @username in the top search.</p>}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {tab === "matches" && (
              <section className="mt-4 rounded-[28px] border border-border bg-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="inline-flex items-center gap-2 font-display text-xl font-bold"><Sparkles className="h-5 w-5 text-primary" /> Your matches</h2>
                  {summary ? (
                    <span className="text-xs text-foreground/55">{summary}</span>
                  ) : (
                    <Link to="/settings" className="inline-flex items-center gap-2 rounded-full border border-primary/40 bg-primary/10 px-4 py-2 text-xs font-semibold text-primary">
                      <Settings2 className="h-3.5 w-3.5" /> Set up study profile
                    </Link>
                  )}
                </div>
                <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[{ label: "Matches", value: matches.length }, { label: "Groups joined", value: joinedGroups.length }, { label: "Open seats", value: openSeats }].map((s) => (
                    <div key={s.label} className="rounded-2xl border border-border bg-card px-3 py-3 text-center">
                      <div className="font-display text-xl font-bold text-primary">{s.value}</div>
                      <div className="mt-0.5 text-[10px] font-semibold uppercase tracking-widest text-foreground/45">{s.label}</div>
                    </div>
                  ))}
                </div>
                {matches.length === 0 ? (
                  <div className="mt-6 rounded-2xl border border-dashed border-border bg-card p-8 text-center">
                    <Sparkles className="mx-auto h-6 w-6 text-primary" />
                    <p className="mt-2 text-sm font-medium">
                      {me.school ? "No matches yet — check back as more students join." : "Set up your study profile and matches will appear here. You can still text people now."}
                    </p>
                  </div>
                ) : (
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    {matches.map(({ p, score, reasons }) => {
                      const expanded = expandedMatch === p.user_id;
                      return (
                        <div key={p.user_id} className="flex flex-col rounded-2xl border border-border bg-card p-4">
                          <div className="flex items-start gap-3">
                            <ScoreRing score={score} />
                            <div className="min-w-0 flex-1">
                              <div className="text-sm font-medium text-foreground">{p.department || "Student"} · {p.level} level</div>
                              <p className="mt-0.5 text-xs text-foreground/50">{[p.school, p.campus_area, p.hostel].filter(Boolean).join(" · ")}</p>
                            </div>
                          </div>
                          {reasons.length > 0 && (
                            <button type="button" onClick={() => setExpandedMatch(expanded ? null : p.user_id)} className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline">
                              <ChevronDown className={`h-3 w-3 transition-transform ${expanded ? "rotate-180" : ""}`} /> Why this match ({reasons.length})
                            </button>
                          )}
                          <div className={`overflow-hidden transition-all duration-300 ${expanded ? "max-h-40 opacity-100" : "max-h-0 opacity-0"}`}>
                            <ul className="mt-1.5 space-y-1">
                              {reasons.map((r) => <li key={r} className="flex items-start gap-1.5 text-[11px] text-foreground/55"><span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-primary" /><span>{r}</span></li>)}
                            </ul>
                          </div>
                          {p.about && <p className="mt-2 line-clamp-2 text-xs text-foreground/55">{p.about}</p>}
                          <div className="mt-auto pt-2">
                            <button
                              onClick={() => openThread("dm", p.user_id)}
                              className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary"
                            >
                              <MessageCircle className="h-3 w-3" /> Message
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}
          </>
        )}

        {showCreate && (
          <div className="fixed inset-x-3 bottom-24 z-50 mx-auto max-w-lg rounded-[26px] border border-border bg-popover text-popover-foreground p-5 shadow-2xl sm:inset-x-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">New study group</h2>
              <button type="button" onClick={() => setShowCreate(false)} className="rounded-full p-2 text-foreground/60 hover:bg-muted" aria-label="Close new group">×</button>
            </div>
            <div className="mt-4 grid gap-3">
              <input aria-label="Group name" value={newGroup.name} onChange={(e) => setNewGroup({ ...newGroup, name: e.target.value })} placeholder="Group name, e.g. CSC 201 night readers" className="rounded-xl border border-border bg-muted px-4 py-3 text-sm text-foreground outline-none placeholder:text-foreground/40 focus:border-primary" />
              <input aria-label="What you are studying" value={newGroup.topic} onChange={(e) => setNewGroup({ ...newGroup, topic: e.target.value })} placeholder="What you are studying" className="rounded-xl border border-border bg-muted px-4 py-3 text-sm text-foreground outline-none placeholder:text-foreground/40 focus:border-primary" />
              <div className="grid gap-3 sm:grid-cols-2">
                <input aria-label="Meeting place" value={newGroup.meeting_place} onChange={(e) => setNewGroup({ ...newGroup, meeting_place: e.target.value })} placeholder="Meeting place, e.g. Main library" className="rounded-xl border border-border bg-muted px-4 py-3 text-sm text-foreground outline-none placeholder:text-foreground/40 focus:border-primary" />
                <input aria-label="Meeting time" value={newGroup.meeting_time} onChange={(e) => setNewGroup({ ...newGroup, meeting_time: e.target.value })} placeholder="Meeting time, e.g. Tue and Thu 6pm" className="rounded-xl border border-border bg-muted px-4 py-3 text-sm text-foreground outline-none placeholder:text-foreground/40 focus:border-primary" />
              </div>
              <button onClick={createGroup} disabled={creating} className="inline-flex items-center justify-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-bold text-primary-foreground disabled:opacity-60">
                {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Create group
              </button>
            </div>
          </div>
        )}

        <button
          type="button"
          aria-label="New group or message"
          onClick={() => setShowCreate(true)}
          className="fixed bottom-24 right-4 z-40 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg sm:right-8"
        >
          <Plus className="h-7 w-7" />
        </button>

        <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md">
          <div className="mx-auto grid w-full min-w-0 max-w-3xl grid-cols-4 px-2 py-2">
            {TABS.map((t) => {
              const active = tab === t.id;
              const badge = t.id === "chats" ? totalUnread : t.id === "people" ? people.length : t.id === "groups" ? groups.length : matches.length;
              return (
                <button key={t.id} type="button" onClick={() => setTab(t.id)} className={`augur-bottom-pill relative flex min-h-[44px] min-w-0 flex-col items-center gap-0.5 rounded-full px-1 py-2 text-[11px] font-semibold ${active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
                  <t.icon className="h-5 w-5" />
                  <span className="max-w-full truncate">{t.label}</span>
                  {badge > 0 && <span className="absolute right-6 top-1 rounded-full bg-primary px-1.5 text-[10px] font-bold text-primary-foreground">{badge > 99 ? "99+" : badge}</span>}
                </button>
              );
            })}
          </div>
        </nav>
      </main>
      <SiteFooter />
      {profileUserId && <ProfileSheet userId={profileUserId} onClose={() => setProfileUserId(null)} />}
    </div>
  );
}
