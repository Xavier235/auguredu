import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { pageMeta, canonical } from "@/lib/seo";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { QUIZ_SETS, QUIZ_SUBJECTS, departmentsOf } from "@/data/examBank";
import type { QuizDepartment } from "@/data/examBank";
import { Brain, CheckCircle2, XCircle, RotateCcw, ArrowRight, Sparkles, WifiOff, Wifi, History } from "lucide-react";
import { saveDraft, loadDraft, saveResult, loadBestMap, clearDraft } from "@/lib/quiz-progress";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { COURSES, DEPARTMENTS } from "@/lib/course-catalogue";
import { resolveQuizDefault, type QuizDefault } from "@/lib/academic-stage";
import { remixAndRemember, setLastSignature, signatureOf } from "@/lib/retry-remix";
import { ConfettiBurst, SuccessCheck } from "@/components/micro-interactions";
import type { GuestQuestion } from "@/data/examBank";

const DEPT_LABEL: Record<QuizDepartment, string> = { arts: "Arts", commercial: "Commercial", science: "Science" };

export const Route = createFileRoute("/quiz")({
  head: () => ({
    meta: pageMeta({
      title: "JAMB, WAEC & NECO Prep in Nigeria | Augur.edu",
      description: "Free instant practice quizzes for JAMB, WAEC and NECO across Arts, Commercial and Science subjects — English, Mathematics, Physics, Chemistry, Biology, Literature, Government, Economics, Accounts and more. Start now, get your score and explanations instantly — no sign-in needed.",
      path: "/quiz",
    }),
    links: canonical("/quiz"),
  }),
  component: QuizPage,
});

function QuizPage() {
  const [setId, setSetId] = useState<string | null>(null);
  const [activeQuestions, setActiveQuestions] = useState<GuestQuestion[] | null>(null);
  const [attempt, setAttempt] = useState(1);
  const [picked, setPicked] = useState<number[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const [online, setOnline] = useState(true);
  const [best, setBest] = useState(loadBestMap());
  const [boardFilter, setBoardFilter] = useState<"all" | "jamb" | "waec" | "neco">("all");
  const [deptFilter, setDeptFilter] = useState<"all" | QuizDepartment>("all");
  const { user } = useAuth();
  const [quizDefault, setQuizDefault] = useState<QuizDefault | null>(null);

  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        let profLevel: string | null = null;
        try {
          const { data: prof } = await supabase.from("profiles").select("level").eq("id", user.id).maybeSingle() as any;
          profLevel = (prof as any)?.level ?? null;
        } catch {}
        let sp: any = null;
        try {
          const { data } = await supabase.from("study_profiles").select("track, level, department, courses, stream").eq("user_id", user.id).maybeSingle() as any;
          sp = data ?? null;
        } catch {}
        const lvl = sp?.level ?? profLevel ?? null;
        setQuizDefault(resolveQuizDefault(
          { studyType: sp?.track ?? null, level: lvl, department: sp?.department ?? null, courses: sp?.courses ?? null },
          COURSES as any,
          DEPARTMENTS as any
        ));
        // Auto-filter board sets to the student's stream (track stream "art" = quiz dept "arts").
        const streamDept = sp?.stream === "science" || sp?.stream === "commercial" ? sp.stream : sp?.stream === "art" ? "arts" : null;
        if (streamDept) setDeptFilter(streamDept);
      } catch {}
    })();
  }, [user?.id]);
  const boardSets = QUIZ_SETS.filter((s) => boardFilter === "all" ? s.board === "jamb" || s.board === "waec" || s.board === "neco" : s.board === boardFilter);
  const deptCounts = (["arts", "commercial", "science"] as const).map((d) => ({ dept: d, count: boardSets.filter((s) => departmentsOf(s).includes(d)).length }));
  const visibleSets = deptFilter === "all" ? boardSets : boardSets.filter((s) => departmentsOf(s).includes(deptFilter));

  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  useEffect(() => {
    if (setId && !submitted && picked.length > 0) saveDraft(setId, picked);
  }, [setId, picked, submitted]);
  const set = QUIZ_SETS.find(s => s.id === setId) ?? null;
  const runQuestions = activeQuestions ?? set?.questions ?? [];
  const score = useMemo(() => {
    return runQuestions.reduce((n, q, i) => n + (picked[i] === q.answer ? 1 : 0), 0);
  }, [runQuestions, picked]);

  const start = (id: string) => {
    const target = QUIZ_SETS.find(s => s.id === id) ?? null;
    setSetId(id);
    setActiveQuestions(target ? [...target.questions] : null);
    if (target) setLastSignature(id, signatureOf(target.questions));
    setAttempt(1);
    setPicked(loadDraft(id) ?? []);
    setSubmitted(false);
  };

  // Retry after a fail: auto-generate a NEW random set from the same bank —
  // random subset (10 from a 20-question bank), shuffled question + option
  // order, and never the same sequence as the attempt just finished.
  const [finishedAt, setFinishedAt] = useState(0);
  // INSTANT score: read picks synchronously, show results now, save in background.
  const finishNow = () => {
    if (!set || submitted) return;
    const instant = runQuestions.reduce((n, q, i) => n + (picked[i] === q.answer ? 1 : 0), 0);
    setSubmitted(true);
    setFinishedAt(Date.now());
    setTimeout(() => { try { saveResult(set.id, instant); setBest(loadBestMap()); } catch {} }, 0);
  };

  const retryWithNewQuestions = () => {
    if (!set) return;
    const fresh = remixAndRemember(set.id, set.questions, Math.min(10, set.questions.length));
    clearDraft(set.id);
    setActiveQuestions(fresh);
    setAttempt((a) => a + 1);
    setPicked([]);
    setSubmitted(false);
  };

  return (
    <div className="page-enter relative min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto max-w-4xl px-4 sm:px-6 pt-16 pb-20">
        <div className="text-center">
          <div className="mb-4 inline-flex flex-wrap justify-center items-center gap-2 rounded-full border border-border bg-card px-4 py-1.5 text-xs text-muted-foreground"><Brain className="h-3 w-3 text-primary" /> Free practice · no sign-in needed</div>
          <div className={`mb-4 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs ${online ? "border border-border bg-card text-muted-foreground" : "bg-amber-500/15 text-amber-700 dark:text-amber-300"}`}>
            {online ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
            {online ? "Offline-ready — works without internet" : "Offline mode — quiz still works, answers save on this device"}
          </div>
          <h1 className="font-display text-4xl font-semibold md:text-5xl">Quiz — JAMB, WAEC {"&"} NECO</h1>
          <p className="mx-auto mt-4 max-w-xl text-muted-foreground">Exam-board practice only — JAMB, WAEC and NECO questions across Arts, Commercial and Science subjects, in instant sets. Pick a subject, answer, and get your score with explanations right away.</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link to="/exam" className="inline-flex min-h-[44px] items-center rounded-full border border-primary/40 bg-primary/10 px-4 py-2 text-xs font-semibold">University quizzes — harder as you climb levels (100 → 600)</Link>
            <Link to="/cbt" className="inline-flex min-h-[44px] items-center rounded-full border border-primary/40 bg-primary/10 px-4 py-2 text-xs font-semibold">Timed CBT simulator</Link>
            <Link to="/snap" className="inline-flex min-h-[44px] items-center rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold">Snap-to-solve</Link>
            <Link to="/scholarships" className="inline-flex min-h-[44px] items-center rounded-full border border-amber-400/40 bg-amber-500/10 px-4 py-2 text-xs font-semibold">Scholarships</Link>
            <Link to="/notes-market" className="inline-flex min-h-[44px] items-center rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold">Notes Market</Link>
          </div>
        </div>

        {!set && (
          <>
          <div className="mt-8 overflow-hidden rounded-3xl border border-primary/30 bg-gradient-to-br from-primary/15 via-card to-card p-5 text-center">
            <p className="text-xs font-semibold uppercase tracking-widest text-primary">University quizzes</p>
            <p className="mt-1 text-sm text-foreground">
              {quizDefault
                ? quizDefault.hasLevelCourse
                  ? `Your year and course are set — you will get ${quizDefault.chip}.`
                  : quizDefault.isFresh
                    ? "New here? You start with 100-level first-year questions."
                    : `You will get ${quizDefault.chip}.`
                : "In university? Your year and course set the questions — new students start at 100-level."}
            </p>
            <Link to="/exam" className="mt-3 inline-flex min-h-[44px] items-center rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground">
              {quizDefault?.chip ?? "100-level · first year"} — start university quiz
            </Link>
            <p className="mt-2 text-xs text-muted-foreground">JAMB, WAEC and NECO boards below are unchanged.</p>
          </div>

          <div className="mt-8 flex flex-wrap justify-center gap-2">
            {(["all", "jamb", "waec", "neco"] as const).map((b) => (
              <button key={b} onClick={() => setBoardFilter(b)} className={`btn-press inline-flex min-h-[44px] items-center rounded-full border px-4 py-1.5 text-sm font-medium ${boardFilter === b ? "border-primary bg-primary/15 text-primary" : "border-border text-muted-foreground"}`}>{b === "all" ? "All boards" : b.toUpperCase()}</button>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button onClick={() => setDeptFilter("all")} className={`btn-press inline-flex min-h-[44px] items-center rounded-full border px-4 py-1.5 text-sm font-medium ${deptFilter === "all" ? "border-primary bg-primary/15 text-primary" : "border-border text-muted-foreground"}`}>All departments · {boardSets.length}</button>
            {deptCounts.map(({ dept, count }) => (
              <button key={dept} onClick={() => setDeptFilter(dept)} className={`btn-press inline-flex min-h-[44px] items-center rounded-full border px-4 py-1.5 text-sm font-medium ${deptFilter === dept ? "border-primary bg-primary/15 text-primary" : "border-border text-muted-foreground"}`}>{DEPT_LABEL[dept]} · {count}</button>
            ))}
          </div>
          <div className="mt-6 grid gap-5 md:grid-cols-3">
            {visibleSets.map((s, idx) => (
              <button key={s.id} onClick={() => start(s.id)} style={{ animationDelay: `${Math.min(idx, 8) * 45}ms` }} className="card-lift row-enter rounded-3xl border border-border bg-card p-6 text-left">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] uppercase tracking-widest text-primary">
                  <span>{s.board.toUpperCase()} style</span>
                  {departmentsOf(s).map((d) => (
                    <span key={d} className={`rounded-full border px-2 py-0.5 normal-case tracking-normal ${d === "arts" ? "border-violet-400/40 text-violet-600 dark:text-violet-300" : d === "commercial" ? "border-amber-400/40 text-amber-600 dark:text-amber-300" : "border-sky-400/40 text-sky-600 dark:text-sky-300"}`}>{DEPT_LABEL[d]}</span>
                  ))}
                </div>
                <h2 className="mt-2 font-display text-xl font-semibold">{s.subject}</h2>
                <p className="mt-2 text-sm text-muted-foreground">{s.description}</p>
                <div className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-primary">Start quiz <ArrowRight className="h-4 w-4" /></div>
                <div className="mt-2 text-xs text-muted-foreground">{s.questions.length} questions · instant score</div>
                {best[s.id] && (<div className="mt-2 inline-flex items-center gap-1 text-xs text-emerald-300"><History className="h-3 w-3" /> Best {best[s.id].best} · {best[s.id].attempts} attempt{best[s.id].attempts > 1 ? "s" : ""}</div>)}
              </button>
            ))}
          </div>
          </>
        )}

        {set && !submitted && (
          <div className="mt-10 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-2xl font-semibold">{set.subject}</h2>
              <div className="flex items-center gap-2">
                <span className="rounded-full border border-border bg-card px-3 py-1 text-xs text-muted-foreground">Attempt {attempt}{attempt > 1 ? " · new random questions" : ""}</span>
                <button onClick={() => setSetId(null)} className="inline-flex min-h-[44px] items-center text-sm text-muted-foreground hover:text-foreground">Choose another</button>
              </div>
            </div>
            {runQuestions.map((q, qi) => (
              <div key={qi} className="rounded-3xl border border-border bg-card p-6">
                <div className="flex gap-2 text-[11px] text-muted-foreground"><span>{qi + 1}/{runQuestions.length}</span><span>·</span><span>{q.topic}</span><span>·</span><span>{q.difficulty}</span></div>
                <p className="mt-2 font-medium">{q.q}</p>
                <div className="mt-4 grid min-w-0 gap-2 sm:grid-cols-2">
                  {q.options.map((o, oi) => (
                    <button key={oi} aria-pressed={picked[qi] === oi} style={{ animationDelay: `${Math.min(oi, 3) * 45}ms` }} onClick={() => { const n = [...picked]; n[qi] = oi; setPicked(n); }} className={`btn-press row-enter min-h-[44px] min-w-0 rounded-2xl border px-4 py-3 text-left text-sm break-words [overflow-wrap:anywhere] ${picked[qi] === oi ? "border-primary bg-primary/10 ring-1 ring-primary/60 font-medium" : "border-border hover:border-primary/40"}`}>
                      <span className="mr-2 font-semibold text-muted-foreground">{String.fromCharCode(65 + oi)}.</span>{o}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <button onClick={finishNow} className="btn-press w-full rounded-full bg-primary py-4 text-sm font-bold text-primary-foreground">Finish & see score now ({picked.length}/{runQuestions.length} answered · unanswered count as wrong)</button>
            {picked.length < runQuestions.length && (<p className="text-center text-xs text-muted-foreground">You can finish now — anything blank is marked wrong and you see your score immediately.</p>)}
          </div>
        )}

        {set && submitted && (
          <div className="mt-10 space-y-6">
            <div className="relative overflow-hidden rounded-3xl border border-border bg-card p-8 text-center">
              <ConfettiBurst show={runQuestions.length > 0 && score / runQuestions.length >= 0.7} />
              {runQuestions.length > 0 && score / runQuestions.length >= 0.7 ? <SuccessCheck className="mx-auto mb-3 h-12 w-12 text-emerald-500" /> : null}
              <div className="font-display text-6xl font-bold text-primary">{score}/{runQuestions.length}</div>
              <p className="mt-2 text-xs font-semibold text-emerald-300">Auto-marked instantly · {score} correct · {runQuestions.length - score} wrong</p>
              <p className="mt-2 text-muted-foreground">{Math.round(score / runQuestions.length * 100)}% · Attempt {attempt} — {score / runQuestions.length >= 0.7 ? "Strong. Keep this momentum." : score / runQuestions.length >= 0.4 ? "Solid start. Review the explanations below." : "Good first attempt. Work through the explanations and retry."}</p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <button onClick={retryWithNewQuestions} className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground"><RotateCcw className="h-4 w-4" /> {score / runQuestions.length >= 0.7 ? "Try again — new random set" : "Retry with new questions"}</button>
                <button onClick={() => { setSetId(null); setSubmitted(false); }} className="inline-flex min-h-[44px] items-center rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground">Try another subject</button>
                <Link to="/predictor" className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-muted px-5 py-2.5 text-sm"><Sparkles className="h-4 w-4" /> Run admission predictor</Link>
              </div>
            </div>
            {runQuestions.map((q, qi) => {
              const ok = picked[qi] === q.answer;
              return (
                <div key={qi} className={`rounded-3xl border border-border bg-card p-6 ${ok ? "" : "augur-shake"}`} style={ok ? undefined : { animationDelay: `${Math.min(qi, 8) * 70}ms` }}>
                  <div className="flex items-start gap-2">{ok ? <CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-300" /> : <XCircle className="mt-0.5 h-5 w-5 text-rose-300" />}{q.q}</div>
                  <p className="mt-3 text-sm text-muted-foreground">Your answer: <span className={ok ? "text-emerald-200" : "text-rose-200"}>{q.options[picked[qi] ?? -1] ?? "—"}</span>{!ok && <> · Correct: <span className="text-emerald-200">{q.options[q.answer]}</span></>}</p>
                  <p className="mt-2 text-sm text-muted-foreground">{q.explanation}</p>
                </div>
              );
            })}
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
