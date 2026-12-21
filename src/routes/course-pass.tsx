import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { pageMeta, canonical } from "@/lib/seo";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { COURSE_PASS_COURSES, type CoursePassCourse } from "@/data/coursePass";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { BookOpen, Check, Loader2, Lock, RotateCcw, Coins } from "lucide-react";

export const Route = createFileRoute("/course-pass")({
  head: () => ({
    meta: pageMeta({
      title: "Course Access | Augur.edu",
      description: "Textbook courses taught to you: primers + gap-closing quizzes. Cheaper than the book, monthly access.",
      path: "/course-pass",
    }),
    links: canonical("/course-pass"),
  }),
  component: CoursePassPage,
});

const WALLET_KEY = "auguredu_wallet_v1";
const PASS_KEY = "auguredu_course_pass_v1";
const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;

type Unlocks = Record<string, number>; // courseId -> expiresAt

function loadUnlocks(): Unlocks {
  try { return JSON.parse(localStorage.getItem(PASS_KEY) || "{}") as Unlocks; } catch { return {}; }
}
function loadPoints(): number {
  try { const w = JSON.parse(localStorage.getItem(WALLET_KEY) || "null"); return Number(w?.points || 0); } catch { return 0; }
}

function CourseCard({ course, unlocks, onBuy, buying }: {
  course: CoursePassCourse;
  unlocks: Unlocks;
  onBuy: (c: CoursePassCourse) => void;
  buying: string | null;
}) {
  const expires = unlocks[course.id] ?? 0;
  const active = expires > Date.now();
  const daysLeft = active ? Math.max(0, Math.ceil((expires - Date.now()) / (24 * 60 * 60 * 1000))) : 0;
  return (
    <article className="rounded-2xl border border-border bg-background/60 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-widest text-primary">{course.code} · {course.level}-level · {course.dept}</p>
          <h3 className="mt-1 text-base font-bold">{course.title}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{course.blurb}</p>
        </div>
        <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-500"><BookOpen className="h-5 w-5" /></span>
      </div>
      <p className="mt-3 text-sm text-muted-foreground">
        Typical textbook: ₦{course.bookPriceNaira.toLocaleString()} · Course access: <strong className="text-foreground">{course.monthPoints.toLocaleString()} pts/month</strong>
      </p>
      <p className="mt-1 text-xs text-muted-foreground">Primer first, then gap-closing quizzes — no handouts written for someone else&apos;s learning.</p>
      {active ? (
        <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-300">
          <Check className="h-3.5 w-3.5" /> Unlocked — {daysLeft} day{daysLeft === 1 ? "" : "s"} left
        </p>
      ) : (
        <button
          type="button"
          disabled={buying === course.id}
          onClick={() => onBuy(course)}
          className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground disabled:opacity-60"
        >
          {buying === course.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Coins className="h-4 w-4" />}
          {buying === course.id ? "Unlocking…" : `Get access — ${course.monthPoints.toLocaleString()} pts/month`}
        </button>
      )}
    </article>
  );
}

function CourseWorkspace({ course }: { course: CoursePassCourse }) {
  const [mode, setMode] = useState<"primer" | "quiz" | "gap">("primer");
  const [answers, setAnswers] = useState<number[]>([]);
  const [result, setResult] = useState<{ correct: number; missed: number[] } | null>(null);

  const activeQuestions = useMemo(() => {
    if (mode === "gap" && result) return result.missed.map((i) => course.quiz[i]);
    return course.quiz;
  }, [mode, result, course.quiz]);

  const pick = (qi: number, oi: number) => {
    if (result && mode === "quiz") return;
    setAnswers((prev) => {
      const base = [...prev];
      base[qi] = oi;
      return base;
    });
  };

  const submit = () => {
    if (mode === "quiz") {
      const missed: number[] = [];
      course.quiz.forEach((qq, i) => { if (answers[i] !== qq.answer) missed.push(i); });
      setResult({ correct: course.quiz.length - missed.length, missed });
    }
  };

  const redo = () => {
    if (!result) return;
    setResult(null);
    setAnswers(course.quiz.map(() => -1));
    setMode(result.missed.length ? "gap" : "quiz");
  };

  if (mode === "primer") {
    return (
      <div className="mt-4 rounded-2xl border border-border bg-card p-4">
        <p className="text-xs font-bold uppercase tracking-widest text-primary">Primer — from zero</p>
        {course.primer.map((p) => (
          <div key={p.heading} className="mt-3">
            <p className="text-sm font-bold">{p.heading}</p>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{p.body}</p>
          </div>
        ))}
        <button type="button" onClick={() => { setAnswers(course.quiz.map(() => -1)); setResult(null); setMode("quiz"); }} className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground">
          Start gap-check quiz <Check className="h-4 w-4" />
        </button>
      </div>
    );
  }

  const qs = mode === "gap" ? activeQuestions : course.quiz;
  return (
    <div className="mt-4 rounded-2xl border border-border bg-card p-4">
      <p className="text-xs font-bold uppercase tracking-widest text-primary">
        {mode === "gap" ? "Gap check — only what you missed" : "Gap-check quiz"}
      </p>
      <div className="mt-3 space-y-4">
        {qs.map((qq, i) => {
          const qi = mode === "gap" ? Number(result?.missed[i] ?? i) : i;
          const chosen = answers[qi];
          return (
            <fieldset key={qi} className="rounded-2xl border border-border p-4">
              <legend className="px-1 text-xs font-bold uppercase tracking-widest text-muted-foreground">Question {i + 1} · {qq.topic}</legend>
              <p className="font-semibold leading-relaxed">{qq.q}</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {qq.options.map((op, oi) => (
                  <button key={oi} type="button" onClick={() => pick(qi, oi)}
                    className={`min-h-[44px] rounded-2xl border px-4 py-3 text-left text-sm font-medium ${chosen === oi ? "border-primary bg-primary/10" : "border-border hover:border-primary/40"}`}>
                    <span className="mr-2 font-bold text-muted-foreground">{String.fromCharCode(65 + oi)}.</span>{op}
                  </button>
                ))}
              </div>
            </fieldset>
          );
        })}
      </div>
      {mode === "quiz" && !result && (
        <button type="button" onClick={submit} disabled={answers.some((a) => a == null || a < 0)}
          className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-bold text-primary-foreground disabled:opacity-60">
          Check my gaps
        </button>
      )}
      {mode === "quiz" && result && (
        <div className="mt-4 rounded-2xl border border-border bg-muted/70 p-4 text-sm">
          <p className="font-bold">{result.correct}/{course.quiz.length} correct</p>
          <p className="mt-1 text-muted-foreground">
            {result.missed.length === 0 ? "No gaps — you know this course cold." : `Gaps in: ${[...new Set(result.missed.map((i) => course.quiz[i].topic))].join(", ")}. Run the gap check to close them.`}
          </p>
          <button type="button" onClick={redo} className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground">
            <RotateCcw className="h-4 w-4" /> {result.missed.length ? "Run gap check now" : "Retake quiz"}
          </button>
        </div>
      )}
      {mode === "gap" && (
        <p className="mt-3 text-xs text-muted-foreground">Answer these, then go back to the primer for anything still shaky and check again — that loop is the whole method.</p>
      )}
    </div>
  );
}

function CoursePassPage() {
  const { user } = useAuth();
  const [points, setPoints] = useState(0);
  const [unlocks, setUnlocks] = useState<Unlocks>({});
  const [buying, setBuying] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    setPoints(loadPoints());
    setUnlocks(loadUnlocks());
  }, []);

  const buy = async (course: CoursePassCourse) => {
    if (!user) { setNotice("Sign in to get course access."); return; }
    if (points < course.monthPoints) {
      setNotice(`Not enough points — you have ${points.toLocaleString()} pts, this course is ${course.monthPoints.toLocaleString()} pts/month. Top up points in the Notes Market.`);
      return;
    }
    setBuying(course.id);
    setNotice("");
    // Phase 2: spend through the spend_my_points RPC only. The server debits
    // atomically with its ledger row; on any error nothing is deducted
    // locally or on the server and the course stays locked.
    const idemKey =
      window.crypto && (window.crypto as any).randomUUID
        ? (window.crypto as any).randomUUID()
        : `course-${user.id}-${course.id}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    try {
      const { data: rows, error } = await (supabase as any).rpc("spend_my_points", {
        p_points: course.monthPoints,
        p_kind: "points_spend",
        p_amount_naira: -course.monthPoints,
        p_listing_id: null,
        p_reference: `Course pass ${course.code} monthly`,
        p_idempotency_key: idemKey,
      });
      if (error) throw new Error(error.message);
      const row = Array.isArray(rows) ? rows[0] : rows;
      const newPoints = Number(row?.points_balance ?? points - course.monthPoints);
      try {
        const w = JSON.parse(localStorage.getItem(WALLET_KEY) || "{}");
        localStorage.setItem(WALLET_KEY, JSON.stringify({ ...w, points: newPoints }));
      } catch {}
      setPoints(newPoints);
      const next = { ...unlocks, [course.id]: Date.now() + THIRTY_DAYS };
      setUnlocks(next);
      try { localStorage.setItem(PASS_KEY, JSON.stringify(next)); } catch {}
      setOpenId(course.id);
      setNotice(`Course access on — ${course.code} is unlocked for 30 days.`);
    } catch (e: any) {
      setNotice(`Blocked: ${e?.message || "could not spend points"} Nothing was deducted.`);
    } finally {
      setBuying(null);
    }
  };

  const activeCourse = openId ? COURSE_PASS_COURSES.find((c) => c.id === openId) : null;

  return (
    <div className="relative min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 sm:px-6 pt-14 pb-20">
        <Link to="/notes-market" className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-semibold">
          ← Notes Market
        </Link>
        <div className="mt-4 rounded-3xl border border-violet-500/25 bg-card p-5 shadow-sm sm:p-7">
          <p className="text-xs font-bold uppercase tracking-widest text-primary">Course Access</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">The textbook, taught to you</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            A book can cost ₦20,000. Most students cannot buy it — but they can learn it. Course Access leans your
            whole course to you, from zero, by primer + short quizzes that find your gaps and quiz you again
            until there are none left. No handouts written for someone else&apos;s learning.
          </p>
          <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-muted px-3 py-1.5 text-xs font-semibold">
            <Lock className="h-3.5 w-3.5 text-primary" /> Points only — never cash, never withdrawable.
          </p>
          <p className="mt-3 text-sm text-muted-foreground">You have <strong className="text-foreground">{points.toLocaleString()} pts</strong> · 1 point = ₦1</p>
        </div>

        <div className="mt-5 grid gap-4">
          {COURSE_PASS_COURSES.map((c) => (
            <div key={c.id}>
              <CourseCard course={c} unlocks={unlocks} onBuy={(cc) => void buy(cc)} buying={buying} />
              {(unlocks[c.id] ?? 0) > Date.now() && (
                <button type="button" onClick={() => setOpenId(openId === c.id ? null : c.id)}
                  className="mt-2 inline-flex min-h-[44px] items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-semibold">
                  {openId === c.id ? "Hide course" : "Open course"} — {c.code}
                </button>
              )}
            </div>
          ))}
        </div>

        {activeCourse && (unlocks[activeCourse.id] ?? 0) > Date.now() && <CourseWorkspace course={activeCourse} />}

        {notice && <p className="mt-4 rounded-2xl bg-muted px-4 py-3 text-sm font-semibold">{notice}</p>}

        <p className="mt-6 text-xs text-muted-foreground">
          Peer notes are trading, not the core product — keep them, share them, but learning here is built for your
          own pace. Questions are original teaching content written for Augur, not copied textbooks.
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
