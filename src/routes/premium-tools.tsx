import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { useAuth } from "@/hooks/use-auth";
import { pageMeta, canonical } from "@/lib/seo";
import { getMyProfileBadges } from "@/lib/chat.functions";
import {
  buildAssignmentBlueprint,
  buildRescuePlan,
  buildSemesterPlanner,
  buildExamCountdownPlan,
  markTheoryAnswer,
  buildSnapSolve,
} from "@/lib/academics.functions";
import { copyText } from "@/lib/clipboard";
import { toast } from "sonner";
import {
  Crown,
  Lock,
  Loader2,
  Sparkles,
  Copy,
  Check,
  ClipboardList,
  TrendingUp,
  CalendarDays,
  Timer,
  PenLine,
  Camera,
} from "lucide-react";

export const Route = createFileRoute("/premium-tools")({
  head: () => ({
    meta: pageMeta({
      title: "Premium Toolbox — Augur.edu",
      description:
        "Paywalled premium tools: assignment blueprints, CGPA rescue plans, semester planners, exam countdown plans, theory marking and snap solve for Nigerian students.",
      path: "/premium-tools",
    }),
    links: canonical("/premium-tools"),
  }),
  component: PremiumToolsPage,
});

type Tier = string;
type ToolKind = "paid" | "lecturer";

const TOOLS: {
  id: string;
  kind: ToolKind;
  title: string;
  body: string;
  plan: string;
  icon: typeof ClipboardList;
}[] = [
  { id: "assignment", kind: "paid", title: "Assignment Blueprint", body: "Turn any assignment title into a section-by-section blueprint with checklist and marks plan.", plan: "Basic", icon: ClipboardList },
  { id: "rescue", kind: "paid", title: "CGPA Rescue Plan", body: "See exactly what average you need per remaining unit to hit your target CGPA — honestly.", plan: "Basic", icon: TrendingUp },
  { id: "semester", kind: "paid", title: "Semester Planner", body: "Week-by-week plan from your exam date, courses and daily hours.", plan: "Basic", icon: CalendarDays },
  { id: "snap", kind: "paid", title: "Snap Solve", body: "Paste a question, get full step-by-step working plus 3 quick checks.", plan: "Basic", icon: Camera },
  { id: "examplan", kind: "lecturer", title: "Exam Countdown Plan", body: "30-day JAMB / WAEC / NECO drill plan with past-question patterns and final-3-days strategy.", plan: "Professor", icon: Timer },
  { id: "theory", kind: "lecturer", title: "Theory Answer Marking", body: "Examiner-style point-by-point marking: where marks are won and lost in your theory answer.", plan: "Professor", icon: PenLine },
];

const inputCls =
  "mt-1 w-full min-w-0 rounded-xl border border-border bg-background/60 px-3 py-2.5 text-sm outline-none focus:border-primary";
const labelCls = "block min-w-0 text-xs text-muted-foreground";
const btnCls =
  "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60";

function resultToText(r: unknown): string {
  if (!r) return "";
  if (typeof r === "string") return r;
  const lines: string[] = [];
  const walk = (v: unknown, prefix = ""): void => {
    if (Array.isArray(v)) {
      v.forEach((item, i) => {
        if (item && typeof item === "object") walk(item, `${prefix}${i + 1}. `);
        else lines.push(`${prefix}${i + 1}. ${String(item)}`);
      });
      return;
    }
    if (v && typeof v === "object") {
      for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
        const name = k.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());
        if (Array.isArray(val) || (val && typeof val === "object")) walk(val, `${name}: `);
        else lines.push(`${name}: ${String(val)}`);
      }
      return;
    }
    lines.push(String(v));
  };
  walk(r);
  return lines.join("\n");
}

function ToolResult({ result }: { result: unknown }) {
  const [copied, setCopied] = useState(false);
  const text = resultToText(result);
  async function copy() {
    const ok = await copyText(text);
    if (ok) {
      setCopied(true);
      toast.success("Copied");
      setTimeout(() => setCopied(false), 1600);
    } else {
      toast.error("Copy failed — long-press the text");
    }
  }
  return (
    <div className="mt-4 min-w-0 rounded-2xl border border-border bg-background/50 p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Result</p>
        <button
          type="button"
          onClick={copy}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-medium"
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="mt-2 min-w-0 select-text whitespace-pre-wrap break-words font-sans text-sm leading-relaxed" style={{ WebkitTouchCallout: "default" } as React.CSSProperties}>
        {text}
      </pre>
    </div>
  );
}

function LockedCard({ tool }: { tool: (typeof TOOLS)[number] }) {
  const Icon = tool.icon;
  return (
    <Link
      to="/pricing"
      className="block min-w-0 rounded-3xl border border-border bg-card p-5 text-card-foreground"
      aria-label={`${tool.title} — ${tool.plan} plan, unlock on pricing`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300">
          <Icon className="h-5 w-5" />
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-600 dark:text-amber-300">
          <Lock className="h-3 w-3" /> {tool.plan}
        </span>
      </div>
      <h3 className="mt-3 min-w-0 break-words text-base font-semibold">{tool.title}</h3>
      <p className="mt-1 min-w-0 break-words text-sm text-muted-foreground">{tool.body}</p>
      <span className="mt-3 inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-primary">
        <Lock className="h-3.5 w-3.5" /> Unlock on Pricing
      </span>
    </Link>
  );
}

function PremiumToolsPage() {
  const { user } = useAuth();
  const badgesFn = useServerFn(getMyProfileBadges);
  const assignmentFn = useServerFn(buildAssignmentBlueprint);
  const rescueFn = useServerFn(buildRescuePlan);
  const semesterFn = useServerFn(buildSemesterPlanner);
  const examPlanFn = useServerFn(buildExamCountdownPlan);
  const theoryFn = useServerFn(markTheoryAnswer);
  const snapFn = useServerFn(buildSnapSolve);

  const [tier, setTier] = useState<Tier>("free");
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<unknown>(null);

  // form state
  const [aTitle, setATitle] = useState("");
  const [aCode, setACode] = useState("");
  const [currentCgpa, setCurrentCgpa] = useState("2.50");
  const [targetCgpa, setTargetCgpa] = useState("4.00");
  const [completedUnits, setCompletedUnits] = useState("50");
  const [remainingUnits, setRemainingUnits] = useState("30");
  const [examDate, setExamDate] = useState("");
  const [courses, setCourses] = useState("");
  const [hours, setHours] = useState("4");
  const [board, setBoard] = useState<"jamb" | "waec" | "neco">("jamb");
  const [subjects, setSubjects] = useState("");
  const [tSubject, setTSubject] = useState("");
  const [tQuestion, setTQuestion] = useState("");
  const [tAnswer, setTAnswer] = useState("");
  const [snapQ, setSnapQ] = useState("");

  useEffect(() => {
    if (!user) {
      setTier("free");
      return;
    }
    badgesFn({})
      .then((r: any) => setTier(r?.subscription_tier ?? "free"))
      .catch(() => setTier("free"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const isPaid = !!tier && tier !== "free";
  const isLecturer = tier === "lecturer";
  const canUse = (kind: ToolKind) => (kind === "lecturer" ? isLecturer : isPaid);

  async function run(id: string, fn: () => Promise<unknown>) {
    if (!user) return toast.error("Sign in to use Premium Toolbox.");
    setBusy(id);
    setResult(null);
    try {
      const r = await fn();
      setResult(r);
      toast.success("Done");
    } catch (e: any) {
      toast.error(e?.message ?? "Could not run that tool.");
    } finally {
      setBusy(null);
    }
  }

  const toolSection = (tool: (typeof TOOLS)[number], body: React.ReactNode) => (
    <section key={tool.id} className="min-w-0 rounded-3xl border border-border bg-card p-5 text-card-foreground sm:p-6">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <tool.icon className="h-4 w-4 shrink-0 text-primary" /> {tool.title}
          </h2>
          <p className="mt-1 min-w-0 break-words text-xs text-muted-foreground">{tool.body}</p>
        </div>
        <span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">{tool.plan}</span>
      </div>
      <div className="mt-4">{body}</div>
    </section>
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-amber-600 dark:text-amber-300">
            <Crown className="h-3.5 w-3.5" /> Premium Toolbox
          </p>
          <h1 className="mt-3 text-[clamp(1.7rem,6vw,2.5rem)] font-bold leading-tight break-words">
            Tools that pay for themselves
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Six extra Augur tools, locked for free users. Basic unlocks the university four; Professor unlocks all six including the JAMB / WAEC / NECO exam tools.
          </p>
          {!user && (
            <p className="mt-3 text-sm">
              <Link to="/auth" className="font-semibold text-primary underline underline-offset-2">
                Sign in
              </Link>{" "}
              to see your plan, or{" "}
              <Link to="/pricing" className="font-semibold text-primary underline underline-offset-2">
                view Pricing
              </Link>
              .
            </p>
          )}
          {user && !isPaid && (
            <Link to="/pricing" className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground">
              <Crown className="h-4 w-4" /> Unlock Premium Toolbox
            </Link>
          )}
        </div>

        <div className="mt-8 grid min-w-0 gap-4 sm:grid-cols-2">
          {TOOLS.map((t) => {
            if (!canUse(t.kind)) {
              return <LockedCard key={t.id} tool={t} />;
            }
            const Icon = t.icon;
            return (
              <div key={t.id} className="min-w-0 rounded-3xl border border-border bg-card p-5 text-card-foreground">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-border bg-muted text-primary">
                  <Icon className="h-5 w-5" />
                </span>
                <h3 className="mt-3 min-w-0 break-words text-base font-semibold">{t.title}</h3>
                <p className="mt-1 min-w-0 break-words text-sm text-muted-foreground">{t.body}</p>
                <span className="mt-3 inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                  <Check className="h-3 w-3" /> Unlocked — {t.plan} included
                </span>
              </div>
            );
          })}
        </div>

        {isPaid && (
          <div className="mt-8 space-y-4">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <Sparkles className="h-4 w-4 text-primary" /> Your tools
            </h2>

            {toolSection(TOOLS[0], (
              <form className="min-w-0 space-y-3" onSubmit={(e) => { e.preventDefault(); void run("assignment", () => assignmentFn({ data: { title: aTitle.trim(), courseCode: aCode.trim() } })); }}>
                <label className={labelCls}>
                  Assignment title
                  <input value={aTitle} onChange={(e) => setATitle(e.target.value)} placeholder="e.g. Water pollution in Lagos" className={inputCls} />
                </label>
                <label className={labelCls}>
                  Course code (optional)
                  <input value={aCode} onChange={(e) => setACode(e.target.value)} placeholder="e.g. CSC 402" className={inputCls} />
                </label>
                <button type="submit" disabled={busy === "assignment"} className={btnCls}>
                  {busy === "assignment" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} {busy === "assignment" ? "Building…" : "Build blueprint"}
                </button>
              </form>
            ))}

            {toolSection(TOOLS[1], (
              <form className="grid min-w-0 gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void run("rescue", () => rescueFn({ data: { currentCgpa: Number(currentCgpa) || 0, targetCgpa: Number(targetCgpa) || 0, completedUnits: Number(completedUnits) || 50, remainingUnits: Number(remainingUnits) || 30 } })); }}>
                <label className={labelCls}>
                  Current CGPA
                  <input value={currentCgpa} onChange={(e) => setCurrentCgpa(e.target.value)} inputMode="decimal" className={inputCls} />
                </label>
                <label className={labelCls}>
                  Target CGPA
                  <input value={targetCgpa} onChange={(e) => setTargetCgpa(e.target.value)} inputMode="decimal" className={inputCls} />
                </label>
                <label className={labelCls}>
                  Completed units
                  <input value={completedUnits} onChange={(e) => setCompletedUnits(e.target.value)} inputMode="numeric" className={inputCls} />
                </label>
                <label className={labelCls}>
                  Remaining units
                  <input value={remainingUnits} onChange={(e) => setRemainingUnits(e.target.value)} inputMode="numeric" className={inputCls} />
                </label>
                <div className="sm:col-span-2">
                  <button type="submit" disabled={busy === "rescue"} className={btnCls}>
                    {busy === "rescue" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} {busy === "rescue" ? "Building…" : "Build rescue plan"}
                  </button>
                </div>
              </form>
            ))}

            {toolSection(TOOLS[2], (
              <form className="min-w-0 space-y-3" onSubmit={(e) => { e.preventDefault(); void run("semester", () => semesterFn({ data: { examDate: examDate.trim(), courses: courses.trim(), hoursPerDay: Number(hours) || 4 } })); }}>
                <label className={labelCls}>
                  Exam date
                  <input value={examDate} onChange={(e) => setExamDate(e.target.value)} placeholder="e.g. 15 April 2027" className={inputCls} />
                </label>
                <label className={labelCls}>
                  Courses (comma separated)
                  <input value={courses} onChange={(e) => setCourses(e.target.value)} placeholder="e.g. CSC 401, MTH 402, GST 480" className={inputCls} />
                </label>
                <label className={labelCls}>
                  Hours per day
                  <input value={hours} onChange={(e) => setHours(e.target.value)} inputMode="numeric" className={inputCls} />
                </label>
                <button type="submit" disabled={busy === "semester"} className={btnCls}>
                  {busy === "semester" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} {busy === "semester" ? "Building…" : "Build semester plan"}
                </button>
              </form>
            ))}

            {toolSection(TOOLS[3], (
              <form className="min-w-0 space-y-3" onSubmit={(e) => { e.preventDefault(); void run("snap", () => snapFn({ data: { question: snapQ.trim() } })); }}>
                <label className={labelCls}>
                  Question (paste or type what the photo shows)
                  <textarea value={snapQ} onChange={(e) => setSnapQ(e.target.value)} rows={4} placeholder="Paste the full question here…" className={`${inputCls} min-h-[110px] select-text resize-y`} style={{ WebkitTouchCallout: "default" } as React.CSSProperties} />
                </label>
                <button type="submit" disabled={busy === "snap"} className={btnCls}>
                  {busy === "snap" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} {busy === "snap" ? "Solving…" : "Solve with steps"}
                </button>
              </form>
            ))}

            {isLecturer && (
              <>
                {toolSection(TOOLS[4], (
                  <form className="min-w-0 space-y-3" onSubmit={(e) => { e.preventDefault(); void run("examplan", () => examPlanFn({ data: { board, subjects: subjects.trim(), examDate: examDate.trim() } })); }}>
                    <label className={labelCls}>
                      Board
                      <select value={board} onChange={(e) => setBoard(e.target.value as "jamb" | "waec" | "neco")} className={inputCls}>
                        <option value="jamb">JAMB</option>
                        <option value="waec">WAEC</option>
                        <option value="neco">NECO</option>
                      </select>
                    </label>
                    <label className={labelCls}>
                      Subjects (comma separated)
                      <input value={subjects} onChange={(e) => setSubjects(e.target.value)} placeholder="e.g. Physics, Chemistry, Mathematics" className={inputCls} />
                    </label>
                    <label className={labelCls}>
                      Exam date
                      <input value={examDate} onChange={(e) => setExamDate(e.target.value)} placeholder="e.g. 20 April 2027" className={inputCls} />
                    </label>
                    <button type="submit" disabled={busy === "examplan"} className={btnCls}>
                      {busy === "examplan" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} {busy === "examplan" ? "Building…" : "Build countdown plan"}
                    </button>
                  </form>
                ))}

                {toolSection(TOOLS[5], (
                  <form className="min-w-0 space-y-3" onSubmit={(e) => { e.preventDefault(); void run("theory", () => theoryFn({ data: { board, subject: tSubject.trim(), question: tQuestion.trim(), answer: tAnswer.trim() } })); }}>
                    <label className={labelCls}>
                      Board
                      <select value={board} onChange={(e) => setBoard(e.target.value as "jamb" | "waec" | "neco")} className={inputCls}>
                        <option value="jamb">JAMB</option>
                        <option value="waec">WAEC</option>
                        <option value="neco">NECO</option>
                      </select>
                    </label>
                    <label className={labelCls}>
                      Subject
                      <input value={tSubject} onChange={(e) => setTSubject(e.target.value)} placeholder="e.g. Physics" className={inputCls} />
                    </label>
                    <label className={labelCls}>
                      Question
                      <textarea value={tQuestion} onChange={(e) => setTQuestion(e.target.value)} rows={3} placeholder="Paste the theory question…" className={`${inputCls} min-h-[90px] select-text resize-y`} style={{ WebkitTouchCallout: "default" } as React.CSSProperties} />
                    </label>
                    <label className={labelCls}>
                      Your answer
                      <textarea value={tAnswer} onChange={(e) => setTAnswer(e.target.value)} rows={4} placeholder="Paste your answer…" className={`${inputCls} min-h-[110px] select-text resize-y`} style={{ WebkitTouchCallout: "default" } as React.CSSProperties} />
                    </label>
                    <button type="submit" disabled={busy === "theory"} className={btnCls}>
                      {busy === "theory" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} {busy === "theory" ? "Marking…" : "Mark my answer"}
                    </button>
                  </form>
                ))}
              </>
            )}

            {result && <ToolResult result={result} />}
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
