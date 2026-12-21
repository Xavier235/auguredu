import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { useAuth } from "@/hooks/use-auth";
import { generateExam, type ExamQuestion } from "@/lib/academics.functions";
import { pageMeta, canonical } from "@/lib/seo";
import { toast } from "sonner";
import { ExplainButton } from "@/components/explain-button";
import { Button } from "@/components/ui/button";
import { saveExamAttempt, setLiveExamQuestions } from "@/lib/exam.functions";
import { remixAndRemember } from "@/lib/retry-remix";
import { loadLastExamPaper, saveLastExamPaper, type CachedExamPaper } from "@/lib/exam-cache";
import { levelDifficulty, levelLabel, resolveQuizDefault, type QuizDefault } from "@/lib/academic-stage";
import { supabase } from "@/integrations/supabase/client";

import { COURSES, DEPARTMENTS } from "@/lib/course-catalogue";
import { Loader2, Timer, Play, RotateCcw, CheckCircle2, XCircle, Trophy } from "lucide-react";
import { ConfettiBurst, QuestionSkeleton, SuccessCheck } from "@/components/micro-interactions";

export const Route = createFileRoute("/exam")({
  head: () => ({
    meta: pageMeta({
      title: "Exams — Post-UTME & University | Augur.edu",
      description:
        "Sit a timed university-paced CBT for Post-UTME or any university course, get instant scoring, a readiness score and full explanations for every question.",
      path: "/exam",
    }),
    links: canonical("/exam"),
  }),
  component: ExamPage,
});

const POST_UTME_SUBJECTS = [
  "Use of English",
  "Mathematics",
  "Physics",
  "Chemistry",
  "Biology",
  "Economics",
  "Government",
  "Literature in English",
  "Commerce",
  "Accounting",
  "Geography",
  "Agricultural Science",
  "Christian Religious Studies",
  "Islamic Studies",
];

function fmt(s: number) {
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

function ExamPage() {
  const { user } = useAuth();
  const build = useServerFn(generateExam);
  const save = useServerFn(saveExamAttempt);
  const setLive = useServerFn(setLiveExamQuestions);
  const [saved, setSaved] = useState(false);

  const [mode, setMode] = useState<"post-utme" | "course">("post-utme");
  const [subject, setSubject] = useState("Use of English");
  const [custom, setCustom] = useState("");
  const [count, setCount] = useState(20);
  const [difficulty, setDifficulty] = useState<"easy" | "standard" | "hard">("easy");
  const [profileLevel, setProfileLevel] = useState<string | null>(null);
  const [levelAuto, setLevelAuto] = useState(true);
  const [quizDefault, setQuizDefault] = useState<QuizDefault | null>(null);
  const [userTouched, setUserTouched] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await supabase.auth.getUser();
        const id = data.user?.id;
        if (!id) return;
        // profiles.level is the display level; study_profiles holds year + course.
        let profLevel: string | null = null;
        try {
          const { data: prof } = await supabase.from("profiles").select("level").eq("id", id).maybeSingle() as any;
          profLevel = (prof as any)?.level ?? null;
        } catch {}
        let sp: any = null;
        try {
          const { data } = await supabase.from("study_profiles").select("track, level, department, courses").eq("user_id", id).maybeSingle() as any;
          sp = data ?? null;
        } catch {}
        const lvl = sp?.level ?? profLevel ?? null;
        if (lvl) {
          setProfileLevel(String(lvl));
          setDifficulty(levelDifficulty(String(lvl)));
        }
        // v59 course-aware default: year + course -> that year + that course.
        const qd = resolveQuizDefault(
          { studyType: sp?.track ?? null, level: lvl, department: sp?.department ?? null, courses: sp?.courses ?? null },
          COURSES as any,
          DEPARTMENTS as any
        );
        setQuizDefault(qd);
        if (!userTouched && qd.isUniversity) {
          setMode("course");
          if (qd.departmentId) setCourseDepartment(qd.departmentId);
          if (qd.courseCode) setCourseCode(qd.courseCode);
        }
      } catch {}
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finishNow = () => {
    // Instant: score is computed synchronously via useMemo, results show now; server save runs in background.
    setSubmitted(true);
  };
  const [minutesPerQ, setMinutesPerQ] = useState(2);
  const [courseDepartment, setCourseDepartment] = useState(DEPARTMENTS[0]?.id ?? "");
  const [courseCode, setCourseCode] = useState("");

  const [loading, setLoading] = useState(false);
  const [title, setTitle] = useState("");
  const [questions, setQuestions] = useState<ExamQuestion[] | null>(null);
  const [paperSource, setPaperSource] = useState<"bank" | "generated" | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [index, setIndex] = useState(0);
  const [left, setLeft] = useState(0);
  const [submitted, setSubmitted] = useState(false);
  const [attempt, setAttempt] = useState(1);
  const [cachedPaper, setCachedPaper] = useState<CachedExamPaper | null>(null);

  useEffect(() => {
    setCachedPaper(loadLastExamPaper());
  }, []);

  const courseOptions = COURSES.filter((course) => course.department === courseDepartment);
  const selectedCourse = courseOptions.find((course) => course.code === courseCode) ?? courseOptions[0];
  const bankAvailable = false; // university-practice papers are generated fresh at university pace

  const running = !!questions && !submitted;

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      setLeft((s) => {
        if (s <= 1) {
          clearInterval(t);
          setSubmitted(true);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [running]);

  const score = useMemo(() => {
    if (!questions) return 0;
    return questions.reduce((n, q, i) => n + (answers[i] === q.answer ? 1 : 0), 0);
  }, [questions, answers]);

  useEffect(() => {
    if (submitted && user) setLive({ data: { questions: [] } }).catch(() => {});
    if (!submitted || !questions || saved || !user) return;
    setSaved(true);
    const byTopic = new Map<string, { topic: string; correct: number; total: number }>();
    questions.forEach((qq, i) => {
      const k = (qq.topic || "General").slice(0, 120);
      const t = byTopic.get(k) ?? { topic: k, correct: 0, total: 0 };
      t.total++;
      if (answers[i] === qq.answer) t.correct++;
      byTopic.set(k, t);
    });
    save({ data: { board: mode === "course" ? "course" : "post-utme", subject: topicName.slice(0, 120), score, total: questions.length, topics: Array.from(byTopic.values()).slice(0, 60) } }).catch(() => {});
  }, [submitted]);

  const topicName =
    mode === "course"
      ? custom.trim() || (selectedCourse ? `${selectedCourse.code} ${selectedCourse.title}` : "University course")
      : custom.trim() || subject;

  async function start() {
    if (!user) {
      toast.error("Sign in to sit a practice test.");
      return;
    }
    const s =
      mode === "course"
        ? custom.trim() || (selectedCourse ? `${selectedCourse.code} ${selectedCourse.title}` : "")
        : !custom.trim()
          ? subject
          : custom.trim();
    if (!s || s.length < 2) {
      toast.error(mode === "course" ? "Enter a course code, for example CSC 201." : "Choose or type a subject.");
      return;
    }
    setLoading(true);
    try {
      const r = await build({ data: { subject: s, mode, count, difficulty } });
      setQuestions(r.questions);
      setPaperSource(r.source);
      // Keep this generated paper on the device so it can be
      // practised again offline, labelled as the saved paper.
      const stored = saveLastExamPaper({ title: r.title, source: r.source, subject: s, questions: r.questions });
      if (stored) setCachedPaper(stored);
      setLive({ data: { questions: r.questions.map((x) => x.q) } }).catch(() => {});
      setTitle(r.title);
      setAnswers({});
      setIndex(0);
      setSubmitted(false);
      setSaved(false);
      setAttempt((a) => a + 1);
      setLeft(r.questions.length * minutesPerQ * 60);
    } catch (e: any) {
      toast.error(
        !navigator.onLine && cachedPaper
          ? "You're offline — practise your saved paper below."
          : (e?.message ?? "Could not start that test."),
      );
    } finally {
      setLoading(false);
    }
  }

  function loadCachedPaper() {
    if (!cachedPaper) return;
    setQuestions(cachedPaper.questions);
    setPaperSource(cachedPaper.source);
    setTitle(`${cachedPaper.title} (saved paper)`);
    setAnswers({});
    setIndex(0);
    setSubmitted(false);
    setSaved(false);
    setAttempt((a) => a + 1);
    setLeft(cachedPaper.questions.length * minutesPerQ * 60);
  }

  function reset() {
    setLive({ data: { questions: [] } }).catch(() => {});
    setQuestions(null);
    setPaperSource(null);
    setSubmitted(false);
    setAnswers({});
    setIndex(0);
  }

  const q = questions?.[index];
  const pct = questions?.length ? Math.round((score / questions.length) * 100) : 0;
  const missedCount = questions?.filter((question, questionIndex) => answers[questionIndex] !== question.answer).length ?? 0;

  function retryMissedQuestions() {
    if (!questions) return;
    const missedRaw = questions.filter((question, questionIndex) => answers[questionIndex] !== question.answer);
    if (!missedRaw.length) return;
    // Remix the missed set: new order + reshuffled options (answer remapped),
    // so the retry is not the same sequence the student just saw.
    const missed = remixAndRemember(`exam-missed-${topicName}`, missedRaw, missedRaw.length);
    setQuestions(missed);
    setTitle(`${topicName} review`);
    setAnswers({});
    setIndex(0);
    setSubmitted(false);
    setSaved(false);
    setLeft(missed.length * minutesPerQ * 60);
    setLive({ data: { questions: missed.map((question) => question.q) } }).catch(() => {});
  }

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <h1 className="font-display text-3xl font-bold sm:text-4xl">Exams — Post-UTME {"&"} University</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          University-paced CBT only — Post-UTME screening and university courses. Answer under the clock, then review your
          score, readiness and explanations.
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          <Link to="/cbt" className="inline-flex min-h-[44px] items-center rounded-full border border-primary/40 bg-primary/10 px-4 py-2 text-xs font-semibold">JAMB CBT simulator</Link>
          <Link to="/snap" className="inline-flex min-h-[44px] items-center rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold">Snap-to-solve</Link>
          <Link to="/scholarships" className="inline-flex min-h-[44px] items-center rounded-full border border-amber-400/40 bg-amber-500/10 px-4 py-2 text-xs font-semibold">Scholarships</Link>
          <Link to="/notes-market" className="inline-flex min-h-[44px] items-center rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold">Notes Market</Link>
        </div>

        {!questions && (
          <div className="mt-8 space-y-5 rounded-3xl border border-border bg-card p-6">
            {quizDefault && (
              <div className="mb-1 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">{quizDefault.chip}</span>
                {quizDefault.hasLevelCourse && quizDefault.courseCode && (
                  <span className="text-xs text-muted-foreground">Your {quizDefault.level}-level {quizDefault.departmentLabel} questions are loaded first — switch the course below if you want a different one.</span>
                )}
                {quizDefault.isFresh && !quizDefault.departmentLabel && (
                  <span className="text-xs text-muted-foreground">New here? You are getting first-year (100-level) questions — set your year and course in your profile to match your level.</span>
                )}
              </div>
            )}
            <div>
              <h2 className="font-display text-lg font-semibold">Set up your test</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {(
                  [
                    ["post-utme", "Post UTME"],
                    ["course", "University course"],
                  ] as const
                ).map(([m, label]) => (
                  <button
                    key={m}
                    onClick={() => { setUserTouched(true); setMode(m); }}
                    className={`rounded-full border px-4 py-1.5 text-sm font-medium transition-colors ${
                      mode === m ? "border-primary bg-primary/15 text-primary" : "border-border hover:bg-accent/10"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {mode === "post-utme" && (
                <label className="text-sm">
                  <span className="text-muted-foreground">Post-UTME subject</span>
                  <select
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-border bg-background/60 px-3 py-2 text-sm outline-none focus:border-primary"
                  >
                    {POST_UTME_SUBJECTS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {mode === "course" && (
                <>
                  <label className="text-sm">
                    <span className="text-muted-foreground">Department</span>
                    <select
                      value={courseDepartment}
                      onChange={(e) => {
                        setUserTouched(true);
                        const nextDepartment = e.target.value;
                        setCourseDepartment(nextDepartment);
                        setCourseCode(COURSES.find((course) => course.department === nextDepartment)?.code ?? "");
                      }}
                      className="mt-1 w-full rounded-lg border border-border bg-background/60 px-3 py-2 text-sm outline-none focus:border-primary"
                    >
                      {DEPARTMENTS.map((department) => (
                        <option key={department.id} value={department.id}>
                          {department.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-sm">
                    <span className="text-muted-foreground">Course</span>
                    <select
                      value={selectedCourse?.code ?? ""}
                      onChange={(e) => { setUserTouched(true); setCourseCode(e.target.value); }}
                      className="mt-1 w-full rounded-lg border border-border bg-background/60 px-3 py-2 text-sm outline-none focus:border-primary"
                    >
                      {courseOptions.map((course) => (
                        <option key={`${course.code}-${course.level}`} value={course.code}>
                          {course.code} · {course.title} ({course.level} level)
                        </option>
                      ))}
                    </select>
                    {selectedCourse && (
                      <span className="mt-1 block text-[11px] text-muted-foreground">
                        {selectedCourse.code} · {DEPARTMENTS.find((d) => d.id === selectedCourse.department)?.name ?? selectedCourse.department} · {selectedCourse.level} level · {selectedCourse.units ?? "?"} units
                      </span>
                    )}
                  </label>
                </>
              )}
              <label className="text-sm">
                <span className="text-muted-foreground">
                  {mode === "course" ? "Or enter another course code or title" : "Or type your own topic"}
                </span>
                <input
                  value={custom}
                  onChange={(e) => setCustom(e.target.value)}
                  placeholder={mode === "course" ? "e.g. PHT 301 Neurological Physiotherapy I" : "e.g. Organic chemistry"}
                  className="mt-1 w-full rounded-lg border border-border bg-background/60 px-3 py-2 text-sm outline-none focus:border-primary"
                />
              </label>
              <label className="text-sm">
                <span className="text-muted-foreground">Questions</span>
                <select
                  value={count}
                  onChange={(e) => setCount(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-border bg-background/60 px-3 py-2 text-sm outline-none focus:border-primary"
                >
                  {[5, 10, 15, 20, 30, 40].map((n) => (
                    <option key={n} value={n}>
                      {n} questions
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm">
                <span className="text-muted-foreground">Difficulty {profileLevel ? <span className="ml-1 rounded-full border border-border px-2 py-0.5 text-[11px] font-semibold text-primary">{levelLabel(profileLevel)} questions{levelAuto ? " · auto from your profile" : ""}</span> : null}</span>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as any)}
                  className="mt-1 w-full rounded-lg border border-border bg-background/60 px-3 py-2 text-sm outline-none focus:border-primary"
                >
                  <option value="easy">Easy warm up (100-level)</option>
                  <option value="standard">Standard exam level (200-level)</option>
                  <option value="hard">Hard, top scorer level (300-level and above)</option>
                </select>
              </label>
              <label className="text-sm">
                <span className="text-muted-foreground">Time per question</span>
                <select
                  value={minutesPerQ}
                  onChange={(e) => setMinutesPerQ(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-border bg-background/60 px-3 py-2 text-sm outline-none focus:border-primary"
                >
                  <option value={1}>1 minute (steady pace)</option>
                  <option value={2}>2 minutes (university pace)</option>
                  <option value={3}>3 minutes (deep study pace)</option>
                  <option value={4}>4 minutes (exam hall pace)</option>
                </select>
              </label>
            </div>

            {cachedPaper && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-primary/30 bg-primary/10 px-3 py-3 text-xs text-muted-foreground">
                <span>
                  <span className="font-semibold text-foreground">Saved paper on this device: </span>
                  {cachedPaper.title} · {cachedPaper.questions.length} questions
                  {cachedPaper.savedAt ? ` · saved ${new Date(cachedPaper.savedAt).toLocaleDateString()}` : ""}
                </span>
                <button
                  onClick={loadCachedPaper}
                  className="inline-flex min-h-[44px] items-center rounded-full border border-primary/40 bg-primary/15 px-4 py-2 text-xs font-semibold text-foreground"
                >
                  Practise saved paper
                </button>
              </div>
            )}

            <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
              Fresh university-paced practice paper generated for your selection — retake it to see if you are admission-ready. New papers need internet; Quiz and CBT practice work offline after first load.
            </p>

            <button
              onClick={start}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-full bg-primary px-4 sm:px-6 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              {loading ? "Building your test" : "Start test"}
            </button>
            {!user && (
              <p className="text-xs text-muted-foreground">
                <Link to="/auth" className="text-primary underline">
                  Sign in
                </Link>{" "}
                to sit a test and keep your scores.
              </p>
            )}
          </div>
        )}

        {loading && <QuestionSkeleton count={2} />}

        {questions && q && !submitted && (
          <div className="mt-8 grid gap-5 xl:grid-cols-[minmax(0,1fr)_19rem]">
            <div className="min-w-0 rounded-3xl border border-border bg-card p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-semibold">{title}</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  {paperSource === "bank" ? "Question-bank practice paper" : "Freshly generated practice paper"} · Attempt {attempt}
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-semibold ${
                  left < 60 ? "border-destructive/50 bg-destructive/10 text-destructive augur-timer-urgent" : "border-border"
                }`}
              >
                <Timer className="h-3.5 w-3.5" /> {fmt(left)}
              </span>
            </div>

            <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-border">
              <div
                className="h-full bg-gradient-to-r from-primary to-accent transition-all"
                style={{ width: `${((index + 1) / questions.length) * 100}%` }}
              />
            </div>

            <div key={index} className="augur-question-enter">
            <p className="mt-4 text-xs text-muted-foreground">
              Question {index + 1} of {questions.length} · {q.topic}
            </p>
            <p className="mt-2 text-[15px] font-medium leading-relaxed">{q.q}</p>

            <div className="mt-4 grid gap-2">
              {q.options.map((opt, oi) => (
                <button
                  key={oi}
                  onClick={() => setAnswers((a) => ({ ...a, [index]: oi }))} aria-pressed={answers[index] === oi} style={{ animationDelay: `${Math.min(oi, 3) * 45}ms` }}
                  className={`btn-press row-enter min-h-[44px] rounded-lg border px-3 py-2 text-left text-sm ${
                    answers[index] === oi
                      ? "border-primary bg-primary/10 ring-1 ring-primary/60 font-medium"
                      : "border-border bg-background/60 hover:bg-accent/10"
                  }`}
                >
                  <span className="mr-2 font-semibold text-muted-foreground">{"ABCD"[oi]}.</span>
                  {opt}
                </button>
              ))}
            </div>

            <ExplainButton
              key={`hint-${index}`}
              question={q.q}
              options={q.options}
              subject={topicName}
              board={mode}
              hintOnly
            />
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-2">
              <button
                onClick={() => setIndex((i) => Math.max(0, i - 1))}
                disabled={index === 0}
                className="rounded-full border border-border px-4 py-1.5 text-sm disabled:opacity-40"
              >
                Previous
              </button>
              {index < questions.length - 1 ? (
                <button
                  onClick={() => setIndex((i) => i + 1)}
                  className="rounded-full bg-primary px-5 py-1.5 text-sm font-semibold text-primary-foreground"
                >
                  Next
                </button>
              ) : (
                <button
                  onClick={finishNow}
                  className="rounded-full bg-primary px-5 py-1.5 text-sm font-semibold text-primary-foreground"
                >
                  Finish & see score now
                </button>
              )}
              <span className="ml-auto text-xs text-muted-foreground">
                Answered {Object.keys(answers).length}/{questions.length}
              </span>
            </div>

            <div className="mt-4 flex flex-wrap gap-1.5 xl:hidden">
              {questions.map((_, i) => (
                <button
                  key={i}
                  onClick={() => setIndex(i)}
                  aria-label={`Go to question ${i + 1}`}
                  className={`min-h-[44px] min-w-[44px] rounded-md border text-[11px] font-semibold ${
                    i === index
                      ? "border-primary bg-primary text-primary-foreground"
                      : answers[i] !== undefined
                        ? "border-primary/40 bg-primary/10 text-primary"
                        : "border-border text-muted-foreground"
                  }`}
                >
                  {i + 1}
                </button>
              ))}
            </div>
            </div>

            <aside className="hidden rounded-3xl border border-border bg-card p-5 xl:sticky xl:top-6 xl:block xl:self-start">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-display text-base font-semibold">Question map</h3>
                <span className="text-xs font-medium text-muted-foreground">
                  {Object.keys(answers).length}/{questions.length}
                </span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">Answered</p>
              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
                {questions.map((_, i) => (
                  <button
                    key={i}
                    onClick={() => setIndex(i)}
                    aria-label={`Go to question ${i + 1}`}
                    className={`aspect-square w-full rounded-md border text-xs font-semibold ${
                      i === index
                        ? "border-primary bg-primary text-primary-foreground"
                        : answers[i] !== undefined
                          ? "border-primary/40 bg-primary/10 text-primary"
                          : "border-border text-muted-foreground"
                    }`}
                  >
                    {i + 1}
                  </button>
                ))}
              </div>
              <div className="mt-5 space-y-2 border-t border-border pt-4 text-xs text-muted-foreground">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-sm bg-primary" /> Current question
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-sm border border-primary/50 bg-primary/10" /> Answered
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-sm border border-border" /> Not answered
                </div>
              </div>
            </aside>
          </div>
        )}

        {questions && submitted && (
          <div className="mt-8 grid gap-5 xl:grid-cols-2">
            <div className="relative overflow-hidden rounded-3xl border border-border bg-card p-6 text-center xl:col-span-2">
              <ConfettiBurst show={pct >= 70} />
              {pct >= 70 ? <SuccessCheck className="mx-auto h-10 w-10 text-emerald-500" /> : <Trophy className="mx-auto h-8 w-8 text-primary" />}
              <h2 className="mt-3 font-display text-2xl font-bold">
                {score} of {questions.length} correct
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {pct}% on {topicName} · Attempt {attempt}.{" "}
                {pct >= 70 ? "That is admission level, keep the pace." : "Review the explanations below, then retry with a fresh set of questions."}
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {pct < 70 && (
                  <button
                    onClick={() => void start()}
                    disabled={loading}
                    className="inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60"
                  >
                    {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />} {loading ? "Building…" : "Retry with new questions"}
                  </button>
                )}
                <button
                  onClick={reset}
                  className="inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> New test
                </button>
                {missedCount > 0 && (
                  <Button onClick={retryMissedQuestions} className="rounded-full">
                    <RotateCcw /> Retry missed ({missedCount})
                  </Button>
                )}
                <Link to="/weakness" className="rounded-full border border-border px-5 py-2 text-sm font-semibold">
                  My weakness report
                </Link>
              </div>
            </div>

            {questions.map((qq, i) => {
              const right = answers[i] === qq.answer;
              return (
                <div key={i} className={`rounded-2xl border border-border bg-card p-5 ${right ? "" : "augur-shake"}`} style={right ? undefined : { animationDelay: `${Math.min(i, 8) * 70}ms` }}>
                  <div className="flex items-start gap-2">
                    {right ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    ) : (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                    )}
                    <p className="text-sm font-medium">
                      {i + 1}. {qq.q}
                    </p>
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Your answer: {answers[i] !== undefined ? qq.options[answers[i]] : "not answered"}
                  </p>
                  <p className="mt-1 text-xs text-emerald-300">Correct: {qq.options[qq.answer]}</p>
                  <p className="mt-2 text-[11px] font-semibold uppercase tracking-wide text-emerald-600 dark:text-emerald-300">Marking guide</p>
                  <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{qq.explanation}</p>
                  <ExplainButton
                    question={qq.q}
                    options={qq.options}
                    correctIndex={qq.answer}
                    chosenIndex={answers[i] ?? null}
                    subject={topicName}
                    board={mode}
                  />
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
