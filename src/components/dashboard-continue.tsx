import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { loadStreak } from "@/lib/cgpa";
import { loadStyle, recordTap, setPref, deriveFormat, deriveSpeed, deriveFocus } from "@/lib/reading-style";
import { COURSE_SOURCE } from "@/data/courseSource";
import {
  ArrowRight,
  TrendingUp,
  MessageCircle,
  ClipboardList,
  FileText,
  BookOpen,
  Flame,
  Target,
  Check,
  X,
} from "lucide-react";

type CourseworkTask = { id: string; title: string; kind: string; due: string; done: boolean };

const card =
  "flex min-w-0 flex-col break-words rounded-3xl border border-border bg-card p-4 sm:p-5 text-card-foreground shadow-sm";

function fmtDate(iso: string | null | undefined) {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso.slice(0, 10);
    return d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
  } catch {
    return iso.slice(0, 10);
  }
}

function dueLabel(due: string) {
  const today = new Date().toISOString().slice(0, 10);
  const tmr = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  if (due < today) return `Overdue · ${fmtDate(due)}`;
  if (due === today) return "Due today";
  if (due === tmr) return "Due tomorrow";
  return `Due ${fmtDate(due)}`;
}

const MOTIVATION = [
  "Small wins daily beat cramming monthly.",
  "One past question today beats ten tomorrow.",
  "Your future self is watching this choice.",
  "Consistent beats intense — show up again tomorrow.",
  "Streaks are built one tiny session at a time.",
];

function levelNum(level: string | null | undefined): number | null {
  if (!level) return null;
  const m = level.match(/(\d{3})/);
  return m ? parseInt(m[1], 10) : null;
}

export function DashboardContinue() {
  const { user } = useAuth();
  const [pred, setPred] = useState<any | null>(null);
  const [chat, setChat] = useState<{ id: string; title: string; room: string; updated_at: string } | null>(null);
  const [tasks, setTasks] = useState<CourseworkTask[]>([]);
  const [dept, setDept] = useState<string | null>(null);
  const [levelStr, setLevelStr] = useState<string | null>(null);
  const [streak, setStreak] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [style, setStyle] = useState(loadStyle());
  const [readingDone, setReadingDone] = useState(false);
  const [readingLeaving, setReadingLeaving] = useState(false);
  const [readingSaved, setReadingSaved] = useState<null | "short" | "deep">(null);

  useEffect(() => {
    try {
      if (loadStyle().pref || localStorage.getItem("auguredu_reading_answered_v1")) setReadingDone(true);
    } catch {}
  }, []);

  const finishReading = (v: "short" | "deep" | null) => {
    if (v) {
      setPref(v);
      setStyle(loadStyle());
      setReadingSaved(v);
      try { localStorage.setItem("auguredu_reading_answered_v1", "1"); } catch {}
    } else {
      try { localStorage.setItem("auguredu_reading_answered_v1", "1"); } catch {}
    }
    setReadingLeaving(true);
    setTimeout(() => setReadingDone(true), 650);
  };

  useEffect(() => {
    try {
      const raw = localStorage.getItem("auguredu_coursework_v1");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setTasks(parsed);
      }
      setStreak(loadStreak().current ?? 0);
    } catch {}
  }, []);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    const timeout = (ms: number) => new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), ms));
    (async () => {
      try {
        const fetchAll = Promise.all([
          supabase.from("predictions").select("label, top_course, top_course_chance, created_at").order("created_at", { ascending: false }).limit(1),
          (supabase as any).from("chat_threads").select("id, title, room, updated_at").order("updated_at", { ascending: false }).limit(1),
          supabase.from("profiles").select("school, level").eq("id", user.id).maybeSingle(),
          (supabase as any).from("study_profiles").select("department, level, school").eq("user_id", user.id).maybeSingle(),
        ]);
        const [{ data: preds }, { data: threads }, { data: prof }, { data: study }] = await Promise.race([fetchAll, timeout(6000)]);
        if (!alive) return;
        setPred((preds as any)?.[0] ?? null);
        const th: any = (threads as any)?.[0] ?? null;
        if (th?.id) setChat(th);
        const pLevel = (prof as any)?.level ?? (study as any)?.level ?? null;
        const pDept = (study as any)?.department ?? null;
        setDept(pDept?.trim() || null);
        setLevelStr(pLevel?.trim() || null);
      } catch {
        /* empty states */
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [user?.id]);

  const nextTask = useMemo(() => {
    const open = tasks.filter((t) => !t.done).sort((a, b) => a.due.localeCompare(b.due));
    return open[0] ?? null;
  }, [tasks]);

  const forYou = useMemo(() => {
    const courses = COURSE_SOURCE as any[];
    const ln = levelNum(levelStr);
    const nd = (dept || "").toLowerCase().trim();
    const filtered = (c: any) => {
      if (nd) {
        const cd = (c.department || "").toLowerCase();
        if (!cd.includes(nd) && !nd.includes(cd)) return false;
      }
      if (ln && c.level && c.level !== ln) return false;
      return true;
    };
    let list = courses.filter(filtered);
    if (list.length < 3) {
      // Fallback: same department ignoring level, else trending
      list = courses.filter((c: any) => {
        if (!nd) return true;
        const cd = (c.department || "").toLowerCase();
        return cd.includes(nd) || nd.includes(cd);
      });
    }
    if (list.length < 3) list = courses.slice(0, 5);
    return list.slice(0, 5);
  }, [dept, levelStr]);

  const format = deriveFormat(style);
  const speed = deriveSpeed(style);
  const focus = deriveFocus(style);
  const forYouTitle =
    format === "concise"
      ? "For you — short reads first"
      : format === "detailed"
        ? "For you — full notes first"
        : format === "quiz"
          ? "For you — one question a day"
          : dept
            ? "For you"
            : "Trending on campus";
  const forYouSub =
    format === "concise"
      ? "2-minute summaries before the long notes"
      : format === "detailed"
        ? "Full notes, the way you like them"
        : format === "quiz"
          ? "One quick question, every day"
          : dept
            ? `Matched to your ${dept}${levelStr ? ` · ${levelStr}` : ""}`
            : "Popular NUC courses this week";

  const focusLine = useMemo(() => {
    const day = Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0).getTime()) / 86400000);
    return MOTIVATION[day % MOTIVATION.length];
  }, []);

  const continueCards = [
    {
      key: "pred",
      icon: TrendingUp,
      label: "Last prediction",
      title: pred ? (pred.label || pred.top_course || "Saved prediction") : "No prediction yet",
      line: pred
        ? `${pred.top_course || "Course"} · ${pred.top_course_chance != null ? pred.top_course_chance + "%" : "—"} · ${fmtDate(pred.created_at)}`
        : "Run your first in 60 seconds",
      cta: pred ? "View" : "Run prediction",
      to: pred ? "/profile" : "/predictor",
      search: undefined as any,
    },
    {
      key: "chat",
      icon: MessageCircle,
      label: "Last chat",
      title: chat ? (chat.title || "Continue chat") : "No chat yet",
      line: chat
        ? `${chat.room === "professor" ? "Professor Augur" : "Study Buddy"} · ${fmtDate(chat.updated_at)}`
        : "Ask Study Buddy — free 20/day",
      cta: chat ? "Open chat" : "Start chat",
      to: "/chat",
      search: chat ? { t: chat.id } : undefined,
    },
    {
      key: "homework",
      icon: ClipboardList,
      label: "Next homework",
      title: nextTask ? nextTask.title : "No deadlines yet",
      line: nextTask ? `${nextTask.kind || "Task"} · ${dueLabel(nextTask.due)}` : "Add your first task",
      cta: nextTask ? "Open board" : "Add task",
      to: "/study-plan",
      search: undefined as any,
    },
    {
      key: "exam",
      icon: FileText,
      label: "Next exam prep",
      title: pred?.top_course ? `Drill past questions` : "Start with a short quiz",
      line: pred?.top_course ? `For ${pred.top_course}` : "2 minutes, uni-paced",
      cta: pred?.top_course ? "Start drill" : "Start quiz",
      to: pred?.top_course ? "/exam" : "/quiz",
      search: undefined as any,
    },
  ];

  if (loading) {
    return (
      <section className="mx-auto w-full max-w-7xl px-4 pt-8 sm:px-6" aria-label="Continue loading">
        <h2 className="text-2xl font-semibold text-foreground md:text-3xl">Continue — pick up where you left off</h2>
        <div className="mt-4 grid min-w-0 gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0,1,2,3].map(i => <div key={i} className="animate-pulse rounded-3xl border border-border bg-card p-4 sm:p-5"><div className="h-10 w-10 rounded-2xl bg-muted" /><div className="mt-3 h-3 w-20 rounded bg-muted" /><div className="mt-2 h-4 w-28 rounded bg-muted" /></div>)}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">Loading where you left off… your courses, chats and homework appear here.</p>
      </section>
    );
  }

  return (
    <>
      {/* Adapts to how you read — disappears once answered */}
      {!readingDone ? (
      <section className={`mx-auto w-full max-w-7xl px-4 pt-6 sm:px-6 transition-all duration-500 ${readingLeaving ? "translate-y-2 opacity-0" : ""}`}>
        <div className="relative flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-border bg-card px-5 py-4 pr-14">
          <button onClick={() => finishReading(null)} aria-label="Dismiss reading preference" className="absolute right-3 top-3 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-muted-foreground hover:bg-muted"><X className="h-4 w-4" /></button>
          <div>
            <p className="text-sm font-semibold text-foreground">Adapts to how you read</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              We notice what you tap — summaries, full notes or quizzes — and order your home for that.
              {format !== "unseen" ? ` Right now: ${format === "concise" ? "short answers" : format === "detailed" ? "deep explanations" : "daily quiz"}${speed !== "unseen" ? ` · ${speed} reader` : ""}${focus !== "unseen" ? ` · ${focus === "cram" ? "late-night cram mode" : "steady pace"}` : ""}.` : ""}
            </p>
          </div>
          <div className="flex items-center gap-1.5" role="group" aria-label="Reading preference">
            <button
              onClick={() => finishReading("short")}
              aria-pressed={style.pref === "short"}
              className={`min-h-[44px] rounded-full px-4 py-2 text-sm font-semibold break-words ${style.pref === "short" ? "bg-primary text-primary-foreground" : "border border-border bg-background text-foreground hover:bg-accent"}`}
            >
              Short answers
            </button>
            <button
              onClick={() => finishReading("deep")}
              aria-pressed={style.pref === "deep"}
              className={`min-h-[44px] rounded-full px-4 py-2 text-sm font-semibold break-words ${style.pref === "deep" ? "bg-primary text-primary-foreground" : "border border-border bg-background text-foreground hover:bg-accent"}`}
            >
              Deep explanations
            </button>
          </div>
          {readingSaved ? (<p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-primary"><Check className="h-3.5 w-3.5" /> Got it — we will adapt to {readingSaved === "short" ? "short answers" : "deep explanations"}. You can change it in Profile.</p>) : null}
        </div>
      </section>
      ) : null}

      {format === "quiz" ? (
        <section className="mx-auto w-full max-w-7xl px-4 pt-4 sm:px-6">
          <Link to="/quiz" onClick={() => recordTap("quiz")} className="flex items-center justify-between gap-3 rounded-3xl border border-amber-500/40 bg-card px-5 py-4">
            <div>
              <p className="text-sm font-semibold text-foreground">Question of the day</p>
              <p className="mt-0.5 text-xs text-muted-foreground">One quick question — that&apos;s your style. Tap to answer.</p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-amber-500/15 px-4 py-2 text-sm font-semibold text-amber-600 dark:text-amber-300">
              Answer <ArrowRight className="h-4 w-4" />
            </span>
          </Link>
        </section>
      ) : null}

      {/* Continue / pick up where you left off */}
      <section aria-label="Continue" className="mx-auto w-full max-w-7xl px-4 pt-8 sm:px-6">
        <h2 className="text-2xl font-semibold text-foreground md:text-3xl">
          Continue — pick up where you left off
        </h2>
        <div className="mt-4 grid min-w-0 gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {continueCards.map((c) => (
            <div key={c.key} className={card}>
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-border bg-muted text-primary">
                <c.icon className="h-5 w-5" />
              </div>
              <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{c.label}</p>
              <p className="mt-1 line-clamp-2 text-sm font-semibold text-foreground">{c.title}</p>
              <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{c.line}</p>
              <Link
                to={c.to}
                search={c.search}
                onClick={() => recordTap(c.key === "chat" ? "chat" : c.key === "exam" ? "exam" : c.key === "homework" ? "notes" : "quiz")}
                className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
              >
                {c.cta} <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* Today's focus + streak */}
      <section className="mx-auto w-full max-w-7xl px-4 pt-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-border bg-card px-5 py-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-orange-500/30 bg-orange-500/10 text-orange-500">
              <Flame className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-semibold text-foreground">
                {streak > 0 ? `${streak}-day streak — come back tomorrow to keep it` : "Start your streak today — 5 minutes counts"}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Today&apos;s focus: 1 short quiz + 1 past-question set. {focusLine}
              </p>
            </div>
          </div>
          <Link
            to="/quiz"
            className="inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90"
          >
            <Target className="h-4 w-4" /> Quick quiz
          </Link>
        </div>
      </section>

      {/* For you / trending */}
      <section className="mx-auto w-full max-w-7xl px-4 pt-6 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-xl font-semibold text-foreground md:text-2xl">{forYouTitle}</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">{forYouSub}</p>
          </div>
          <Link to="/courses" className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline">
            Browse all notes <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        <div className="mt-3 flex max-w-full gap-2 overflow-x-auto scroll-smooth pb-1">
          {forYou.map((c: any) => (
            <Link
              key={c.code + c.title}
              to="/courses"
              search={{ q: c.code }}
              onClick={() => recordTap("notes")}
              className="inline-flex shrink-0 items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-medium text-foreground hover:bg-muted"
            >
              <BookOpen className="h-4 w-4 text-primary" />
              {c.code} · {c.title}
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
