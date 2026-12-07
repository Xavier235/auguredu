import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { GroupChat } from "@/components/group-chat";
import { DirectChat } from "@/components/direct-chat";
import {
  EMPTY_PROFILE,
  fetchStudyProfile,
  splitList,
  studyProfileSummary,
  type StudyProfile,
} from "@/components/study-profile-form";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { pageMeta, canonical } from "@/lib/seo";
import { toast } from "sonner";
import {
  Users,
  MapPin,
  Clock,
  Plus,
  LogIn,
  LogOut,
  Loader2,
  Sparkles,
  MessageCircle,
  MessagesSquare,
  Settings2,
  Search,
  ChevronDown,
} from "lucide-react";

export const Route = createFileRoute("/campus")({
  head: () => ({
    meta: pageMeta({
      title: "Cross Campus Study Matching and Study Group Sync | Augur.edu",
      description:
        "Find Nigerian students studying the same course at your level, match by campus area and hostel, and join or create a study group that meets on a real timetable.",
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
};

type Tab = "matches" | "groups" | "chats";

const TABS: { id: Tab; label: string; icon: typeof Users }[] = [
  { id: "matches", label: "Matches", icon: Sparkles },
  { id: "groups", label: "Groups", icon: Users },
  { id: "chats", label: "Active chats", icon: MessagesSquare },
];

/**
 * Weighted match. Shared course codes and overlapping free days matter most
 * after department and level, because those decide whether two students can
 * actually sit down and read together.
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
          className={`h-full rounded-full transition-all duration-500 ${full ? "bg-amber-400" : "bg-primary"}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className={`text-[10px] font-semibold ${full ? "text-amber-400" : "text-muted-foreground"}`}>
        {full ? "Full" : `${count}/${capacity}`}
      </span>
    </div>
  );
}

function CampusPage() {
  const { user } = useAuth();
  const [me, setMe] = useState<StudyProfile>(EMPTY_PROFILE);
  const [loading, setLoading] = useState(true);
  const [peers, setPeers] = useState<StudyProfile[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [myGroups, setMyGroups] = useState<string[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [creating, setCreating] = useState(false);
  const [tab, setTab] = useState<Tab>("matches");
  const [dmWith, setDmWith] = useState<string | null>(null);
  const [openChat, setOpenChat] = useState<string | null>(null);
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

  const load = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const [{ data: allProfiles }, { data: allGroups }, { data: members }] = await Promise.all([
      supabase.from("study_profiles").select("*").eq("discoverable", true).limit(300),
      supabase.from("study_groups").select("*, member_count").order("created_at", { ascending: false }).limit(100),
      supabase.from("study_group_members").select("group_id, user_id").eq("user_id", user.id),
    ]);
    setPeers(((allProfiles ?? []) as any[]).filter((p) => p.user_id !== user.id));
    setGroups((allGroups ?? []) as any[]);
    const tally: Record<string, number> = {};
    const mineIds: string[] = [];
    for (const g of (allGroups ?? []) as any[]) tally[g.id] = Number(g.member_count) || 0;
    for (const m of (members ?? []) as any[]) mineIds.push(m.group_id);
    setCounts(tally);
    setMyGroups(mineIds);
    setLoading(false);
  }, [user?.id]);

  useEffect(() => {
    load();
  }, [load]);

  // Refresh the local summary whenever the student saves their profile in Settings.
  useEffect(() => {
    if (!user) return;
    const onStorage = () => {
      fetchStudyProfile(user.id).then((p) => p && setMe(p));
    };
    onStorage();
    window.addEventListener("focus", onStorage);
    return () => window.removeEventListener("focus", onStorage);
  }, [user?.id]);

  const matches = useMemo(() => {
    if (!me.school && !me.department) return [];
    return peers
      .map((p) => ({ p, ...matchDetail(me, p) }))
      .filter((m) => m.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 12);
  }, [peers, me]);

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

  // Keep a chat selected whenever there is at least one joined group.
  useEffect(() => {
    if (joinedGroups.length > 0 && !joinedGroups.some((g) => g.id === openChat)) {
      setOpenChat(joinedGroups[0].id);
    }
  }, [joinedGroups, openChat]);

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
    toast.success("Study group created.");
    load();
  }

  async function toggleGroup(id: string, joined: boolean) {
    if (!user) return toast.error("Sign in to join a group.");
    // Optimistic update so the count and button flip instantly.
    setCounts((prev) => ({ ...prev, [id]: Math.max(0, (prev[id] ?? 0) + (joined ? -1 : 1)) }));
    setMyGroups((prev) =>
      joined ? prev.filter((g) => g !== id) : [...prev, id],
    );
    const { error } = joined
      ? await supabase.from("study_group_members").delete().eq("group_id", id).eq("user_id", user.id)
      : await supabase.from("study_group_members").insert({ group_id: id, user_id: user.id } as any);
    if (error) {
      toast.error(error.message);
      load();
      return;
    }
    toast.success(joined ? "You left the group." : "You joined the group.");
    if (!joined) {
      setOpenChat(id);
      setTab("chats");
    }
    load();
  }

  const summary = studyProfileSummary(me);
  const activeGroup = joinedGroups.find((g) => g.id === openChat) ?? null;

  const tabBadges: Record<Tab, number | null> = {
    matches: matches.length || null,
    groups: groups.length || null,
    chats: joinedGroups.length || null,
  };

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <h1 className="font-display text-3xl font-bold sm:text-4xl">Cross campus study matching</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Match with students on the same course, level and campus area, then read together in a study group chat with
          a real meeting place and time.
        </p>

        {!user ? (
          <div className="glass mt-8 rounded-3xl p-10 text-center text-sm text-muted-foreground">
            <Link to="/auth" className="text-primary underline">
              Sign in
            </Link>{" "}
            to set up your study profile and see matches.
          </div>
        ) : loading ? (
          <div className="glass mt-8 flex items-center gap-2 rounded-3xl p-10 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin text-primary" /> Loading your campus
          </div>
        ) : (
          <div className="mt-8 space-y-6">
            {/* Compact profile summary */}
            <section className="glass flex flex-wrap items-center justify-between gap-4 rounded-3xl p-6">
              <div className="min-w-0">
                <h2 className="font-display text-lg font-semibold">Your study profile</h2>
                {summary ? (
                  <>
                    <p className="mt-1 text-sm text-muted-foreground">{summary}</p>
                    {me.about && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{me.about}</p>}
                  </>
                ) : (
                  <p className="mt-1 text-sm text-muted-foreground">
                    No study profile yet. Set it up once and you will start appearing in matches.
                  </p>
                )}
              </div>
              <Link
                to="/settings"
                className="inline-flex items-center gap-2 rounded-full border border-primary/40 bg-primary/10 px-4 py-2 text-sm font-semibold text-primary transition-colors hover:bg-primary/20"
              >
                <Settings2 className="h-4 w-4" />
                {summary ? "Edit study profile" : "Set up study profile"}
              </Link>
            </section>

            {/* Tabs */}
            <div className="flex gap-1.5">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border px-3 py-2 text-xs font-semibold transition-all duration-300 ${
                    tab === t.id
                      ? "border-primary bg-primary/15 text-primary shadow-sm shadow-primary/10"
                      : "border-border text-muted-foreground hover:border-primary/40 hover:text-foreground"
                  }`}
                >
                  <t.icon className="h-3.5 w-3.5" /> {t.label}
                  {tabBadges[t.id] !== null && (
                    <span
                      className={`rounded-full px-1.5 py-px text-[10px] font-bold ${
                        tab === t.id ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {tabBadges[t.id]}
                    </span>
                  )}
                </button>
              ))}
            </div>

            {/* Matches */}
            <section className={`glass rounded-3xl p-6 ${tab === "matches" ? "block" : "hidden"}`}>
              <h2 className="inline-flex items-center gap-2 font-display text-lg font-semibold">
                <Sparkles className="h-4 w-4 text-primary" /> Your matches
              </h2>

              {/* Stats strip */}
              <div className="mt-4 grid grid-cols-3 gap-2">
                {[
                  { label: "Matches", value: matches.length },
                  { label: "Groups joined", value: joinedGroups.length },
                  { label: "Open seats", value: openSeats },
                ].map((s) => (
                  <div key={s.label} className="rounded-2xl border border-border bg-background/50 px-3 py-3 text-center">
                    <div className="font-display text-xl font-bold text-primary">{s.value}</div>
                    <div className="mt-0.5 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                      {s.label}
                    </div>
                  </div>
                ))}
              </div>

              {matches.length === 0 ? (
                <div className="mt-6 rounded-2xl border border-dashed border-border bg-background/40 p-8 text-center">
                  <Sparkles className="mx-auto h-6 w-6 text-primary" />
                  <p className="mt-2 text-sm font-medium">
                    {me.school
                      ? "No matches yet — check back as more students join."
                      : "Set up your study profile and matches will appear here."}
                  </p>
                  {!me.school && (
                    <Link
                      to="/settings"
                      className="mt-3 inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
                    >
                      <Settings2 className="h-3.5 w-3.5" /> Set up my study profile
                    </Link>
                  )}
                </div>
              ) : (
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {matches.map(({ p, score, reasons }) => {
                    const expanded = expandedMatch === p.user_id;
                    return (
                      <div
                        key={p.user_id}
                        className="flex flex-col rounded-2xl border border-border bg-background/50 p-4 transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lg hover:shadow-primary/10"
                      >
                        <div className="flex items-start gap-3">
                          <ScoreRing score={score} />
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-medium">
                              {p.department || "Student"} · {p.level} level
                            </div>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {[p.school, p.campus_area, p.hostel].filter(Boolean).join(" · ")}
                            </p>
                          </div>
                        </div>

                        {reasons.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setExpandedMatch(expanded ? null : p.user_id)}
                            className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
                          >
                            <ChevronDown
                              className={`h-3 w-3 transition-transform duration-300 ${expanded ? "rotate-180" : ""}`}
                            />
                            Why this match ({reasons.length})
                          </button>
                        )}
                        <div
                          className={`overflow-hidden transition-all duration-300 ${expanded ? "max-h-40 opacity-100" : "max-h-0 opacity-0"}`}
                        >
                          <ul className="mt-1.5 space-y-1">
                            {reasons.map((r) => (
                              <li key={r} className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
                                <span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-primary" />
                                <span>{r}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        {p.about && <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">{p.about}</p>}
                        <p className="mt-2 text-[11px] text-muted-foreground">
                          {p.availability && (
                            <span className="mr-3 inline-flex items-center gap-1">
                              <Clock className="h-3 w-3" /> {p.availability}
                            </span>
                          )}
                          {p.contact_handle && <span>Reach: {p.contact_handle}</span>}
                        </p>

                        <div className="mt-auto pt-2">
                          {user && (dmWith === p.user_id ? (
                            <DirectChat
                              userId={user.id}
                              peerId={p.user_id}
                              peerLabel={p.department || "your match"}
                              senderName={user.email?.split("@")[0] ?? "Student"}
                              onClose={() => setDmWith(null)}
                            />
                          ) : (
                            <button
                              onClick={() => setDmWith(p.user_id)}
                              className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/20"
                            >
                              <MessageCircle className="h-3 w-3" /> Message
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Groups */}
            <section className={`glass rounded-3xl p-6 ${tab === "groups" ? "block" : "hidden"}`}>
              <h2 className="inline-flex items-center gap-2 font-display text-lg font-semibold">
                <Users className="h-4 w-4 text-primary" /> Study groups
              </h2>

              {/* Search + filter chips */}
              <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    value={groupQuery}
                    onChange={(e) => setGroupQuery(e.target.value)}
                    placeholder="Search by name, topic, school or department"
                    className="w-full rounded-full border border-border bg-background/60 py-2.5 pl-9 pr-4 text-sm outline-none transition-colors placeholder:text-muted-foreground/70 focus:border-primary"
                  />
                </div>
                <div className="flex gap-1.5">
                  {(["all", "joined", "open"] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setGroupFilter(f)}
                      className={`rounded-full border px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
                        groupFilter === f
                          ? "border-primary bg-primary/15 text-primary"
                          : "border-border text-muted-foreground hover:border-primary/40"
                      }`}
                    >
                      {f === "open" ? "Open seats" : f}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4 grid gap-2 rounded-2xl border border-border bg-background/50 p-4">
                <input
                  value={newGroup.name}
                  onChange={(e) => setNewGroup({ ...newGroup, name: e.target.value })}
                  placeholder="Group name, e.g. CSC 201 night readers"
                  className="rounded-lg border border-border bg-background/60 px-3 py-2 text-sm outline-none focus:border-primary"
                />
                <input
                  value={newGroup.topic}
                  onChange={(e) => setNewGroup({ ...newGroup, topic: e.target.value })}
                  placeholder="What you are studying"
                  className="rounded-lg border border-border bg-background/60 px-3 py-2 text-sm outline-none focus:border-primary"
                />
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    value={newGroup.meeting_place}
                    onChange={(e) => setNewGroup({ ...newGroup, meeting_place: e.target.value })}
                    placeholder="Meeting place, e.g. Main library"
                    className="rounded-lg border border-border bg-background/60 px-3 py-2 text-sm outline-none focus:border-primary"
                  />
                  <input
                    value={newGroup.meeting_time}
                    onChange={(e) => setNewGroup({ ...newGroup, meeting_time: e.target.value })}
                    placeholder="Meeting time, e.g. Tue and Thu 6pm"
                    className="rounded-lg border border-border bg-background/60 px-3 py-2 text-sm outline-none focus:border-primary"
                  />
                </div>
                <button
                  onClick={createGroup}
                  disabled={creating}
                  className="inline-flex w-fit items-center gap-2 rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60"
                >
                  {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Create group
                </button>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {filteredGroups.length === 0 && (
                  <p className="text-sm text-muted-foreground sm:col-span-2">
                    {groups.length === 0
                      ? "No groups yet, be the first to start one."
                      : "No groups match your search."}
                  </p>
                )}
                {filteredGroups.map((g) => {
                  const joined = myGroups.includes(g.id);
                  const count = counts[g.id] ?? 0;
                  return (
                    <div
                      key={g.id}
                      className="flex flex-col rounded-2xl border border-border bg-background/50 p-4 transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lg hover:shadow-primary/10"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold">{g.name}</h3>
                        {joined && (
                          <span className="rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                            Joined
                          </span>
                        )}
                      </div>
                      {g.topic && <p className="mt-1 text-xs text-muted-foreground">{g.topic}</p>}
                      <p className="mt-1.5 text-[11px] text-muted-foreground">
                        {[g.school, g.department, g.level && `${g.level} level`].filter(Boolean).join(" · ")}
                      </p>
                      <p className="mt-1.5 flex flex-wrap gap-3 text-[11px] text-muted-foreground">
                        {g.meeting_place && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3" /> {g.meeting_place}
                          </span>
                        )}
                        {g.meeting_time && (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" /> {g.meeting_time}
                          </span>
                        )}
                      </p>
                      <CapacityBar count={count} capacity={g.capacity || 0} />
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <button
                          onClick={() => toggleGroup(g.id, joined)}
                          className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                            joined
                              ? "border border-border hover:bg-accent/10"
                              : "bg-primary text-primary-foreground hover:bg-primary/90"
                          }`}
                        >
                          {joined ? <LogOut className="h-3 w-3" /> : <LogIn className="h-3 w-3" />}
                          {joined ? "Leave group" : "Join group"}
                        </button>
                        {joined && (
                          <button
                            onClick={() => {
                              setOpenChat(g.id);
                              setTab("chats");
                            }}
                            className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/20"
                          >
                            <MessagesSquare className="h-3 w-3" /> Open chat
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Active chats */}
            <section className={`glass rounded-3xl p-6 ${tab === "chats" ? "block" : "hidden"}`}>
              <h2 className="inline-flex items-center gap-2 font-display text-lg font-semibold">
                <MessagesSquare className="h-4 w-4 text-primary" /> Active chats
                {joinedGroups.length > 0 && (
                  <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold text-primary-foreground">
                    {joinedGroups.length}
                  </span>
                )}
              </h2>

              {joinedGroups.length === 0 ? (
                <div className="mt-6 rounded-2xl border border-dashed border-border bg-background/40 p-8 text-center">
                  <MessagesSquare className="mx-auto h-6 w-6 text-primary" />
                  <p className="mt-2 text-sm font-medium">No active chats yet</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Join a study group and its chat opens here, right on this page.
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab("groups")}
                    className="mt-3 inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
                  >
                    <Users className="h-3.5 w-3.5" /> Browse groups
                  </button>
                </div>
              ) : (
                <div className="mt-4 grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
                  {/* Mobile chips */}
                  <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 py-1 lg:hidden">
                    {joinedGroups.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setOpenChat(g.id)}
                        className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                          openChat === g.id
                            ? "border-primary bg-primary/15 text-primary"
                            : "border-border text-muted-foreground"
                        }`}
                      >
                        {g.name}
                      </button>
                    ))}
                  </div>

                  {/* Desktop list */}
                  <div className="hidden flex-col gap-2 lg:flex">
                    {joinedGroups.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setOpenChat(g.id)}
                        className={`rounded-2xl border p-3 text-left transition-colors ${
                          openChat === g.id
                            ? "border-primary bg-primary/10"
                            : "border-border bg-background/50 hover:border-primary/40"
                        }`}
                      >
                        <div className="text-sm font-semibold">{g.name}</div>
                        <div className="mt-0.5 text-[11px] text-muted-foreground">
                          {counts[g.id] ?? 0}/{g.capacity} members
                          {g.meeting_time ? ` · ${g.meeting_time}` : ""}
                        </div>
                      </button>
                    ))}
                  </div>

                  {/* Selected chat */}
                  <div className="min-w-0">
                    {activeGroup && user ? (
                      <GroupChat
                        key={activeGroup.id}
                        groupId={activeGroup.id}
                        groupName={activeGroup.name}
                        userId={user.id}
                        senderName={String(
                          user.user_metadata?.display_name ?? user.email?.split("@")[0] ?? "Student",
                        ).slice(0, 60)}
                      />
                    ) : (
                      <p className="rounded-2xl border border-dashed border-border bg-background/40 p-8 text-center text-sm text-muted-foreground">
                        Pick a group to open its chat.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </section>
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
