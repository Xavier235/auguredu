import { pageMeta, canonical, serviceJsonLd } from "@/lib/seo";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { PageHero } from "@/components/page-hero";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { LibraryReadingLog } from "@/components/library-reading-log";
import { SORTED_UNIVERSITIES } from "@/lib/universities";
import { useServerFn } from "@tanstack/react-start";
import { getLeaderboard, getMyXp, awardStudyDayXp, XP_PER_STUDIED_DAY } from "@/lib/chat.functions";
import {
  buildStudyPlan,
  classify,
  loadStreak,
  markTodayComplete,
  rewardFor,
  nextMilestone,
  MILESTONES,
  type StreakState,
  type Reward,
} from "@/lib/cgpa";
import {
  Target,
  TrendingUp,
  Clock,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  Flame,
  Trophy,
  Sparkles,
  ArrowRight,
  Plus,
  Trash2,
} from "lucide-react";


export const XP_MILESTONES = [
  { xp: 0, label: "Beginner" },
  { xp: 50, label: "Rising" },
  { xp: 100, label: "Scholar" },
  { xp: 200, label: "Achiever" },
  { xp: 500, label: "Topper" },
  { xp: 1000, label: "Legend" },
];

function weekDates(): string[] {
  const now = new Date();
  const day = (now.getDay() + 6) % 7; // Mon=0
  const monday = new Date(now); monday.setDate(now.getDate() - day);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday); d.setDate(monday.getDate() + i);
    return d.toISOString().slice(0, 10);
  });
}
function loadList(key: string): string[] {
  try { const v = JSON.parse(localStorage.getItem(key) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; }
}
function loadNum(key: string): number {
  try { return Number(localStorage.getItem(key) || 0) || 0; } catch { return 0; }
}

export const Route = createFileRoute("/study-plan")({
  head: () => ({
    meta: pageMeta({
      title: "Personal Study Workflow & Streaks | Augur.edu",
      description:
        "Build a weekly study plan tuned to your target CGPA, log daily sessions, keep a streak and track every course you have read.",
      path: "/study-plan",
    }),
    links: canonical("/study-plan"),
    scripts: serviceJsonLd({
      name: "Personal Study Workflow",
      serviceType: "Study planning",
      description: "Weekly study planning, streak tracking and verified reading logs for Nigerian students.",
      path: "/study-plan",
    }),
  }),

  component: StudyPlanPage,
});

type CourseworkTask = { id: string; title: string; kind: string; due: string; done: boolean };

function CourseworkBoard() {
  const [tasks, setTasks] = useState<CourseworkTask[]>([]);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState("Assignment");
  const [due, setDue] = useState("");
  useEffect(() => {
    try {
      setTasks(JSON.parse(localStorage.getItem("auguredu_coursework_v1") || "[]"));
    } catch {}
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem("auguredu_coursework_v1", JSON.stringify(tasks));
    } catch {}
  }, [tasks]);
  const today = new Date().toISOString().slice(0, 10);
  const sorted = [...tasks].sort((a, b) => (a.done === b.done ? a.due.localeCompare(b.due) : a.done ? 1 : -1));
  function add() {
    if (!title.trim() || !due) return;
    setTasks((t) => [...t, { id: `cw-${Date.now()}`, title: title.trim(), kind, due, done: false }]);
    setTitle("");
    setDue("");
    toast.success("Added to your coursework board");
  }
  return (
    <div className="glass rounded-3xl p-6">
      <h2 className="flex items-center gap-2 font-semibold"><Calendar className="h-4 w-4 text-primary" /> Coursework board</h2>
      <p className="mt-1 text-xs text-muted-foreground">Assignments, labs and group projects with deadlines — saved on your device.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <input aria-label="Assignment title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Assignment title e.g. Q3 lab report" className="min-w-0 w-full flex-1 rounded-lg sm:min-w-[180px] border border-border bg-background/60 px-3 py-2 text-sm outline-none" />
        <select aria-label="Coursework type" value={kind} onChange={(e) => setKind(e.target.value)} className="rounded-lg border border-border bg-background/60 px-3 py-2 text-sm">
          {["Assignment", "Lab report", "Group project", "Seminar", "Other"].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <input aria-label="Due date" type="date" value={due} onChange={(e) => setDue(e.target.value)} className="rounded-lg border border-border bg-background/60 px-3 py-2 text-sm" />
        <button onClick={add} className="inline-flex items-center gap-1 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">
          <Plus className="h-4 w-4" /> Add
        </button>
      </div>
      <div className="mt-4 space-y-2">
        {sorted.length === 0 && <p className="text-xs text-muted-foreground">Nothing due. Add the first assignment, lab or group deadline.</p>}
        {sorted.map((t) => {
          const overdue = !t.done && t.due < today;
          return (
            <div key={t.id} className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm ${overdue ? "border-destructive/50" : "border-border/60"}`}>
              <button onClick={() => setTasks((arr) => arr.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)))} aria-label="Toggle done" className="shrink-0">
                {t.done ? <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" /> : <span className="block h-4 w-4 rounded-full border border-border" />}
              </button>
              <span className={t.done ? "flex-1 text-muted-foreground line-through" : "flex-1"}>
                {t.title} <span className="text-xs text-muted-foreground">· {t.kind}</span>
              </span>
              <span className={`text-xs ${overdue ? "font-semibold text-destructive" : "text-muted-foreground"}`}>{overdue ? "Overdue · " : ""}{t.due}</span>
              <button onClick={() => setTasks((arr) => arr.filter((x) => x.id !== t.id))} aria-label="Delete" className="text-muted-foreground hover:text-destructive">
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

type CrashDay = { date: string; items: string[]; done: boolean };

function CrashPlan() {
  const [examDate, setExamDate] = useState("");
  const [topicsText, setTopicsText] = useState("");
  const [days, setDays] = useState<CrashDay[]>([]);
  useEffect(() => {
    try {
      setDays(JSON.parse(localStorage.getItem("auguredu_crash_plan_v1") || "[]"));
    } catch {}
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem("auguredu_crash_plan_v1", JSON.stringify(days));
    } catch {}
  }, [days]);
  function build() {
    if (!examDate) {
      toast.error("Pick your exam date first");
      return;
    }
    const topics = topicsText.split(",").map((t) => t.trim()).filter(Boolean);
    if (topics.length === 0) topics.push("Core syllabus topics", "Past-question papers");
    const end = new Date(examDate + "T12:00:00");
    const out: CrashDay[] = [];
    for (let i = 14; i >= 1; i--) {
      const d = new Date(end);
      d.setDate(d.getDate() - (i - 1));
      const items: string[] = [];
      if (i <= 3) {
        items.push("Full past-question paper (timed)", "Marking review of weak topics", "Sleep early — light revision only");
      } else if (i % 7 === 0) {
        items.push("Spaced repetition: re-do your hardest topics", "Timed drill on weak topics");
      } else {
        const t1 = topics[(14 - i) % topics.length];
        items.push(`Study ${t1} + notes`, `Practice questions on ${t1}`, "Summarise the day into flashcards");
      }
      out.push({ date: d.toISOString().slice(0, 10), items, done: false });
    }
    setDays(out);
    toast.success("14-day crash plan built");
  }
  return (
    <div className="glass rounded-3xl p-6">
      <h2 className="flex items-center gap-2 font-semibold"><Flame className="h-4 w-4 text-amber-500" /> 14-day crash plan</h2>
      <p className="mt-1 text-xs text-muted-foreground">Drop in your exam date and subjects — get a day-by-day plan, saved on your device.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <input aria-label="Exam date" type="date" value={examDate} onChange={(e) => setExamDate(e.target.value)} className="rounded-lg border border-border bg-background/60 px-3 py-2 text-sm" />
        <input aria-label="Subjects" value={topicsText} onChange={(e) => setTopicsText(e.target.value)} placeholder="Subjects e.g. Physics, Maths, Chemistry" className="min-w-0 w-full flex-1 rounded-lg sm:min-w-[220px] border border-border bg-background/60 px-3 py-2 text-sm outline-none" />
        <button onClick={build} className="inline-flex items-center gap-1 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">
          <Sparkles className="h-4 w-4" /> Build plan
        </button>
      </div>
      <div className="mt-4 space-y-2">
        {days.map((d, i) => (
          <div key={d.date} className="rounded-xl border border-border/60 px-3 py-2 text-sm">
            <button onClick={() => setDays((arr) => arr.map((x, j) => (j === i ? { ...x, done: !x.done } : x)))} className="flex w-full items-center gap-2 text-left">
              <span className={d.done ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"}>●</span>
              <span className={d.done ? "font-medium line-through text-muted-foreground" : "font-medium"}>
                Day {i + 1} · {d.date}
              </span>
            </button>
            <ul className="mt-1 space-y-0.5 pl-6 text-xs text-muted-foreground">
              {d.items.map((it) => (
                <li key={it}>• {it}</li>
              ))}
            </ul>
          </div>
        ))}
        {days.length === 0 && <p className="text-xs text-muted-foreground">Your day-by-day plan will appear here.</p>}
      </div>
    </div>
  );
}

function StudyPlanPage() {
  const { user } = useAuth();
  const [myUniversity, setMyUniversity] = useState("");
  useEffect(() => {
    try { setMyUniversity(window.localStorage.getItem("auguredu_my_university") || ""); } catch {}
    if (user?.id) {
      supabase.from("profiles").select("school").eq("id", user.id).single().then(({ data }: any) => {
        if (data?.school) setMyUniversity(data.school);
      });
    }
  }, [user?.id]);
  const [currentCgpa, setCurrentCgpa] = useState(3.2);
  const [targetCgpa, setTargetCgpa] = useState(4.0);
  const [unitsCompleted, setUnitsCompleted] = useState(60);
  const [upcomingUnits, setUpcomingUnits] = useState(18);
  const [weeklyStudyHours, setWeeklyStudyHours] = useState(15);
  const [attendancePct, setAttendancePct] = useState(80);
  const [sleepHours, setSleepHours] = useState(6);
  const [level, setLevel] = useState<"100" | "200" | "300" | "400" | "500" | "600">("200");

  // Streak state — loaded from localStorage on mount
  const [streak, setStreak] = useState<StreakState>({
    current: 0,
    longest: 0,
    lastCompletedDate: null,
    totalDaysCompleted: 0,
  });
  const [reward, setReward] = useState<Reward | null>(null);
  const awardStudy = useServerFn(awardStudyDayXp);
  const fetchLeaderboard = useServerFn(getLeaderboard);
  const fetchMyXp = useServerFn(getMyXp);
  const [studiedDays, setStudiedDays] = useState<string[]>([]);
  const [studiedMeta, setStudiedMeta] = useState<Record<string, string>>({});
  const [xpTotal, setXpTotal] = useState(0);
  const [leaderboard, setLeaderboard] = useState<any[]>([]);
  const [myName, setMyName] = useState("You");
  const [pending, setPending] = useState<{ date: string; focus: string } | null>(null);
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [justLogged, setJustLogged] = useState(false);

  useEffect(() => {
    setStreak(loadStreak());
  }, []);

  const uid = user?.id ?? "guest";
  useEffect(() => {
    const days = loadList(`auguredu_studied_days_${uid}`);
    setStudiedDays(days);
    try { setStudiedMeta(JSON.parse(localStorage.getItem(`auguredu_studied_meta_${uid}`) || "{}")); } catch {}
    const savedXp = loadNum(`auguredu_xp_${uid}`);
    setXpTotal(savedXp || days.length * XP_PER_STUDIED_DAY);
    if (user?.id) {
      supabase.from("profiles").select("display_name, username").eq("id", user.id).maybeSingle().then(({ data }: any) => {
        if (data?.display_name) setMyName(data.display_name);
        else if (data?.username) setMyName(`@${data.username}`);
      });
      fetchMyXp().then((r: any) => {
        if (r?.xp) setXpTotal((prev) => Math.max(prev, r.xp));
      }).catch(() => {});
      fetchLeaderboard().then((r: any) => setLeaderboard(Array.isArray(r) ? r : [])).catch(() => {});
    }
  }, [uid]);

  useEffect(() => { try { localStorage.setItem(`auguredu_studied_days_${uid}`, JSON.stringify(studiedDays)); } catch {} }, [studiedDays, uid]);
  useEffect(() => { try { localStorage.setItem(`auguredu_studied_meta_${uid}`, JSON.stringify(studiedMeta)); } catch {} }, [studiedMeta, uid]);
  useEffect(() => { try { localStorage.setItem(`auguredu_xp_${uid}`, String(xpTotal)); } catch {} }, [xpTotal, uid]);

  const dates = weekDates();
  const xpMilestone = [...XP_MILESTONES].reverse().find((m) => xpTotal >= m.xp) ?? XP_MILESTONES[0];
  const nextXpMilestone = XP_MILESTONES.find((m) => m.xp > xpTotal);
  const xpProgress = nextXpMilestone ? Math.min(100, ((xpTotal - xpMilestone.xp) / (nextXpMilestone.xp - xpMilestone.xp)) * 100) : 100;

  function requestMark(dateStr: string, focusLabel: string) {
    if (studiedDays.includes(dateStr)) {
      setStudiedDays((d) => d.filter((x) => x !== dateStr));
      setXpTotal((x) => Math.max(0, x - XP_PER_STUDIED_DAY));
      toast.info(`${dateStr} unmarked`);
      return;
    }
    setPending({ date: dateStr, focus: focusLabel });
    setConfirmChecked(false);
  }

  async function toggleStudied(dateStr: string, focusLabel: string) {
    const already = studiedDays.includes(dateStr);
    if (already) {
      setStudiedDays((d) => d.filter((x) => x !== dateStr));
      setXpTotal((x) => Math.max(0, x - XP_PER_STUDIED_DAY));
      toast.info(`${dateStr} unmarked`);
      return;
    }
    const nextDays = [...studiedDays, dateStr];
    setStudiedDays(nextDays);
    setStudiedMeta((m) => ({ ...m, [dateStr]: focusLabel }));
    const nextXp = xpTotal + XP_PER_STUDIED_DAY;
    setXpTotal(nextXp);
    toast.success(`+${XP_PER_STUDIED_DAY} XP — ${dateStr} marked as studied`);
    if (user?.id) {
      try { const res: any = await awardStudy({ data: { date: dateStr } }); if (res?.total) setXpTotal((prev) => Math.max(prev, res.total)); } catch {}
      try { const lb: any = await fetchLeaderboard(); if (Array.isArray(lb)) setLeaderboard(lb); } catch {}
    }
    setPending(null);
    if (dateStr === new Date().toISOString().slice(0, 10)) logToday();
  }

  const leaderboardRows = (() => {
    const map = new Map<string, any>();
    for (const r of leaderboard) map.set(r.user_id, { name: r.display_name || r.username || "Student", xp: r.xp ?? 0, days: null as number | null, streak: null as number | null, isYou: false });
    const myId = user?.id ?? "me";
    const existing = map.get(myId);
    map.set(myId, { name: myName, xp: Math.max(xpTotal, existing?.xp ?? 0), days: studiedDays.length, streak: streak.current, isYou: true });
    return [...map.values()].sort((a, b) => b.xp - a.xp);
  })();

  const plan = useMemo(
    () =>
      buildStudyPlan({
        currentCgpa,
        targetCgpa,
        unitsCompleted,
        upcomingUnits,
        weeklyStudyHours,
        attendancePct,
        sleepHoursPerNight: sleepHours,
        level,
      }),
    [
      currentCgpa,
      targetCgpa,
      unitsCompleted,
      upcomingUnits,
      weeklyStudyHours,
      attendancePct,
      sleepHours,
      level,
    ],
  );

  const todayIso = new Date().toISOString().slice(0, 10);
  const alreadyToday = streak.lastCompletedDate === todayIso;
  const target = nextMilestone(streak.current);
  const milestoneProgress = Math.min(100, (streak.current / target) * 100);

  function logToday() {
    const { next, reward, alreadyDone } = markTodayComplete(streak);
    setStreak(next);
    if (!alreadyDone && reward) {
      setReward(reward);
      setJustLogged(true);
      setTimeout(() => setJustLogged(false), 2500);
    }
  }

  return (
    <div className="bg-grid min-h-screen">
      <SiteHeader />

      <main className="mx-auto max-w-7xl px-4 sm:px-6 pb-20 pt-12">
        <PageHero
          align="left"
          eyebrow="For students already in university"
          title={<>Personal <span className="text-gradient">study workflow</span>.</>}
          lede={<>Tell us your target. We&apos;ll tell you exactly how many hours to study and turn each day you show up into a streak with rewards.</>}
        />
          <div className="mt-5 flex flex-col gap-2 rounded-3xl border border-border bg-card p-4 sm:flex-row sm:items-center">
            <label className="flex-1 text-sm">
              <span className="font-medium">My university — type yours</span>
              <input value={myUniversity} onChange={(e) => setMyUniversity(e.target.value)} list="augur-university-options" placeholder="e.g. University of Lagos — or type any university" className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
              <datalist id="augur-university-options">
                {SORTED_UNIVERSITIES.map((u) => (
                  <option key={u.id} value={u.name} label={`${u.shortName} — ${u.state}`} />
                ))}
              </datalist>
            </label>
            <button type="button" onClick={async () => { const v = myUniversity.trim(); if (!v) return; try { window.localStorage.setItem("auguredu_my_university", v); } catch {} if (user) { await supabase.from("profiles").update({ school: v }).eq("id", user.id); toast.success("Saved to your profile"); } else { toast.success("Saved on this device"); } }} className="rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground">Save</button>
          </div>
          <div className="mt-5">
            <Link
              to="/cgpa"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
            >
              Forecast my CGPA first → <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

        {/* Streak hero */}
        <section className="glass mb-8 rounded-3xl p-6 md:p-8">
          <div className="grid items-center gap-6 md:grid-cols-2">
            <div>
              <div className="flex items-center gap-3">
                <div className="relative">
                  <Flame
                    className={`h-12 w-12 ${
                      streak.current > 0 ? "text-orange-400" : "text-muted-foreground"
                    }`}
                  />
                  {justLogged && (
                    <Sparkles className="absolute -right-2 -top-2 h-5 w-5 animate-ping text-primary" />
                  )}
                </div>
                <div>
                  <div className="text-xs uppercase tracking-widest text-muted-foreground">
                    Current streak
                  </div>
                  <div className="font-display text-5xl font-semibold">
                    {streak.current}
                    <span className="ml-2 text-base font-normal text-muted-foreground">
                      day{streak.current === 1 ? "" : "s"}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-5 space-y-2">
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Next milestone: {target} days</span>
                  <span>
                    {streak.current}/{target}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-surface">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-orange-400 via-primary to-accent transition-all"
                    style={{ width: `${milestoneProgress}%` }}
                  />
                </div>
              </div>

              <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3 text-center">
                <MiniStat label="Longest" value={streak.longest} icon={Trophy} />
                <MiniStat label="Total days" value={streak.totalDaysCompleted} icon={CheckCircle2} />
                <MiniStat
                  label="Today"
                  value={alreadyToday ? "✓" : "—"}
                  icon={Calendar}
                />
              </div>
            </div>

            <div className="space-y-4">
              <button
                onClick={logToday}
                disabled={alreadyToday}
                className={`w-full rounded-2xl px-4 sm:px-6 py-5 text-sm font-semibold transition-all ${
                  alreadyToday
                    ? "cursor-not-allowed bg-surface text-muted-foreground"
                    : "bg-primary text-primary-foreground hover:glow-primary"
                }`}
              >
                {alreadyToday
                  ? "✓ Today's study already logged — see you tomorrow"
                  : "I studied today — log it 🔥"}
              </button>

              {reward && (
                <div
                  className={`rounded-2xl border border-primary/40 bg-gradient-to-br from-primary/15 to-accent/10 p-5 ${
                    justLogged ? "animate-in fade-in zoom-in" : ""
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="text-4xl">{reward.emoji}</div>
                    <div>
                      <div className="font-display text-lg font-semibold">
                        {reward.title}
                      </div>
                      <div className="text-sm text-muted-foreground">
                        {reward.message}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div>
                <div className="mb-2 text-xs uppercase tracking-widest text-muted-foreground">
                  Milestones
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {MILESTONES.map((m) => {
                    const reached = streak.longest >= m;
                    const r = rewardFor(m);
                    return (
                      <div
                        key={m}
                        title={`${m} days — ${r.title}`}
                        className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs ${
                          reached
                            ? "border-primary/60 bg-primary/10 text-foreground"
                            : "border-border text-muted-foreground"
                        }`}
                      >
                        <span>{r.emoji}</span>
                        <span>{m}d</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>

        
        <section className="glass mb-8 rounded-3xl p-6" aria-label="XP Leaderboard">
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold"><Trophy className="h-5 w-5 text-primary" /> XP Leaderboard</h2>
          <p className="mt-1 text-xs text-muted-foreground">Mark a day as studied on your plan to earn +10 XP. Your rank updates here instantly.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <MiniStat label="Your XP" value={xpTotal} icon={Trophy} />
            <MiniStat label="Days studied" value={studiedDays.length} icon={CheckCircle2} />
            <MiniStat label="Milestone" value={xpMilestone.label} icon={Sparkles} />
          </div>
          <div className="mt-4">
            <div className="flex justify-between text-xs text-muted-foreground"><span>XP milestone: {xpMilestone.label} ({xpMilestone.xp} XP)</span><span>{nextXpMilestone ? `Next: ${nextXpMilestone.label} (${nextXpMilestone.xp} XP)` : "Max reached"}</span></div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface"><div className="h-full rounded-full bg-gradient-to-r from-primary to-accent transition-all" style={{ width: `${xpProgress}%` }} /></div>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead><tr className="text-xs uppercase tracking-widest text-muted-foreground"><th className="py-2 pr-3">Rank</th><th className="py-2 pr-3">Name</th><th className="py-2 pr-3">XP</th><th className="py-2 pr-3">Days studied</th><th className="py-2 pr-3">Streak</th><th className="py-2">Confirmed</th></tr></thead>
              <tbody>
                {leaderboardRows.length === 0 ? <tr><td colSpan={6} className="py-3 text-muted-foreground">No XP yet — mark today as studied to appear here.</td></tr> : leaderboardRows.map((r, i) => (
                  <tr key={i} className={`border-t border-border/60 ${r.isYou ? "bg-primary/10 font-semibold" : ""}`}><td className="py-2 pr-3">{i + 1}</td><td className="py-2 pr-3 min-w-0"><span className="block truncate">{r.name}{r.isYou ? " (You)" : ""}</span></td><td className="py-2 pr-3">{r.xp}</td><td className="py-2 pr-3">{r.days ?? "—"}</td><td className="py-2 pr-3">{r.streak ?? "—"}</td><td className="py-2">{r.isYou && r.days ? "✓ Confirmed" : "—"}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <h3 className="mt-6 text-sm font-semibold">Studied days</h3>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[420px] text-left text-sm">
              <thead><tr className="text-xs uppercase tracking-widest text-muted-foreground"><th className="py-2 pr-3">Date</th><th className="py-2 pr-3">Focus</th><th className="py-2">Studied</th></tr></thead>
              <tbody>
                {studiedDays.length === 0 ? <tr><td colSpan={3} className="py-3 text-muted-foreground">Nothing marked yet.</td></tr> : [...studiedDays].sort().reverse().map((d) => (
                  <tr key={d} className="border-t border-border/60"><td className="py-2 pr-3">{d}</td><td className="py-2 pr-3 min-w-0"><span className="block truncate">{studiedMeta[d] ?? "Study session"}</span></td><td className="py-2">✓ Confirmed +{XP_PER_STUDIED_DAY} XP</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <LibraryReadingLog />

        {/* Inputs + plan */}
        <section className="grid gap-6 lg:grid-cols-5">
          <div className="glass space-y-5 rounded-3xl p-6 lg:col-span-2">
            <div>
              <label className="text-sm font-medium">
                Target CGPA — aiming for{" "}
                <span className="text-gradient">{targetCgpa.toFixed(2)}</span> (
                {classify(targetCgpa)})
              </label>
              <input aria-label="Target CGPA"
                type="range"
                min={1}
                max={5}
                step={0.05}
                value={targetCgpa}
                onChange={(e) => setTargetCgpa(Number(e.target.value))}
                className="mt-3 w-full accent-primary"
              />
            </div>

            <NumberField label="Current CGPA" value={currentCgpa} onChange={setCurrentCgpa} step={0.01} min={0} max={5} />
            <NumberField label="Units completed so far" value={unitsCompleted} onChange={setUnitsCompleted} step={1} min={0} max={300} />
            <NumberField label="Units this upcoming semester" value={upcomingUnits} onChange={setUpcomingUnits} step={1} min={1} max={40} />
            <NumberField label="Current weekly study hours" value={weeklyStudyHours} onChange={setWeeklyStudyHours} step={1} min={0} max={80} />
            <NumberField label="Lecture attendance %" value={attendancePct} onChange={setAttendancePct} step={1} min={0} max={100} />
            <NumberField label="Sleep hours / night" value={sleepHours} onChange={setSleepHours} step={0.5} min={3} max={12} />

            <div>
              <label className="mb-1 block text-xs uppercase tracking-widest text-muted-foreground">
                Current level
              </label>
              <select aria-label="Current level"
                value={level}
                onChange={(e) => setLevel(e.target.value as typeof level)}
                className="w-full rounded-xl border border-border bg-surface/60 px-3 py-2.5 text-sm outline-none"
              >
                {["100", "200", "300", "400", "500", "600"].map((l) => (
                  <option key={l} value={l}>
                    {l} level
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-5 lg:col-span-3">
            <div className="glass grid gap-4 rounded-3xl p-6 sm:grid-cols-3">
              <PlanStat
                icon={TrendingUp}
                label="Required semester GPA"
                value={plan.requiredSemesterGpa.toFixed(2)}
                hint={plan.feasibility}
                tone={
                  plan.feasibility === "Impossible" ||
                  plan.feasibility === "Very tough"
                    ? "warn"
                    : "good"
                }
              />
              <PlanStat
                icon={Clock}
                label="Recommended hours / week"
                value={`${plan.recommendedWeeklyHours}h`}
                hint={`${plan.hoursPerUnit}h per unit`}
              />
              <PlanStat
                icon={Calendar}
                label="Daily average"
                value={`${(plan.recommendedWeeklyHours / 7).toFixed(1)}h`}
                hint="Across 6 active days"
              />
            </div>

            <div className="glass rounded-3xl p-6">
              <h2 className="font-display text-lg font-semibold">
                Your week, mapped out
              </h2>
              <div className="mt-4 space-y-2">
                {plan.dailyBreakdown.map((d, i) => {
                  const dateStr = dates[i] ?? "";
                  const studied = studiedDays.includes(dateStr);
                  return (
                  <div
                    key={d.day}
                    className={`grid grid-cols-4 sm:grid-cols-12 items-center gap-3 rounded-xl border px-4 py-3 ${studied ? "border-primary/60 bg-primary/10" : "border-border/60 bg-surface/40"}`}
                  >
                    <div className="col-span-2 font-display font-semibold">{d.day}<span className="block text-[11px] font-normal text-muted-foreground">{dateStr}</span></div>
                    <div className="col-span-2 font-display text-lg text-gradient">
                      {d.hours}h
                    </div>
                    <div className="col-span-8 text-sm text-muted-foreground">
                      {d.focus}
                    </div>
                    <div className="col-span-4 sm:col-span-12">
                      <button type="button" onClick={() => requestMark(dateStr, d.focus)} aria-pressed={studied} className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold ${studied ? "bg-primary text-primary-foreground" : "border border-border bg-background/60 hover:border-primary/50"}`}>
                        {studied ? `✓ Studied (+${XP_PER_STUDIED_DAY} XP)` : `Mark as studied (+${XP_PER_STUDIED_DAY} XP)`}
                      </button>
                    </div>
                  </div>
                  );
                })}
              </div>
            </div>

            {plan.warnings.length > 0 && (
              <div className="rounded-3xl border border-destructive/40 bg-destructive/10 p-6">
                <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-destructive">
                  <AlertTriangle className="h-4 w-4" /> Warnings
                </div>
                <ul className="space-y-2 text-sm">
                  {plan.warnings.map((w, i) => (
                    <li key={i} className="text-muted-foreground">• {w}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="glass rounded-3xl p-6">
              <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
                <Target className="h-4 w-4 text-primary" /> Action items
              </div>
              <ul className="space-y-2 text-sm">
                {plan.actions.map((a, i) => (
                  <li key={i} className="flex gap-2 text-muted-foreground">
                    <span className="text-primary">→</span> {a}
                  </li>
                ))}
              </ul>
            </div>
            <CourseworkBoard />
            <CrashPlan />
          </div>
        </section>

        {pending && (
          <div className="fixed inset-0 z-[130] flex items-end justify-center bg-black/50 p-4 sm:items-center" role="dialog" aria-label="Confirm studied" onClick={() => setPending(null)}>
            <div className="w-full max-w-md rounded-3xl border border-border bg-card p-6 text-card-foreground shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <h3 className="font-display text-lg font-semibold">Confirm you studied</h3>
              <p className="mt-1 text-sm text-muted-foreground">{pending.date} · {pending.focus}</p>
              <p className="mt-2 text-sm">Did you actually read/study this? XP is only added after you confirm.</p>
              <label className="mt-4 flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border border-border px-3 py-2 text-sm">
                <input type="checkbox" checked={confirmChecked} onChange={(e) => setConfirmChecked(e.target.checked)} className="h-5 w-5 accent-primary" />
                <span>I studied this</span>
              </label>
              <div className="mt-4 flex gap-2">
                <button type="button" onClick={() => setPending(null)} className="min-h-[44px] flex-1 rounded-xl border border-border px-4 text-sm font-semibold">Cancel</button>
                <button type="button" disabled={!confirmChecked} onClick={() => toggleStudied(pending.date, pending.focus)} className="min-h-[44px] flex-1 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-40">Confirm +{XP_PER_STUDIED_DAY} XP</button>
              </div>
            </div>
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}

function NumberField({
  label,
  value,
  onChange,
  step = 1,
  min,
  max,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  step?: number;
  min?: number;
  max?: number;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs uppercase tracking-widest text-muted-foreground">
        {label}
      </span>
      <input
        type="number"
        value={value}
        step={step}
        min={min}
        max={max}
        onChange={(e) => onChange(Number(e.target.value) || 0)}
        className="w-full rounded-xl border border-border bg-surface/60 px-3 py-2.5 text-sm outline-none focus:border-primary"
      />
    </label>
  );
}

function PlanStat({
  icon: Icon,
  label,
  value,
  hint,
  tone = "good",
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  hint?: string;
  tone?: "good" | "warn";
}) {
  return (
    <div className="rounded-2xl border border-border/60 bg-surface/40 p-4">
      <Icon className="h-4 w-4 text-primary" />
      <div className="mt-3 text-xs uppercase tracking-widest text-muted-foreground">
        {label}
      </div>
      <div className="mt-1 font-display text-2xl font-semibold">{value}</div>
      {hint && (
        <div
          className={`mt-1 text-xs ${
            tone === "warn" ? "text-destructive" : "text-muted-foreground"
          }`}
        >
          {hint}
        </div>
      )}
    </div>
  );
}

function MiniStat({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string | number;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="rounded-xl border border-border/60 bg-surface/40 p-3">
      <Icon className="mx-auto h-3.5 w-3.5 text-muted-foreground" />
      <div className="mt-1 font-display text-lg font-semibold">{value}</div>
      <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
        {label}
      </div>
    </div>
  );
}
