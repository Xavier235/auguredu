import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { pageMeta, canonical } from "@/lib/seo";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { QUIZ_SETS } from "@/data/examBank";
import type { GuestQuestion } from "@/data/examBank";
import { Timer, Calculator, Flag, CheckCircle2, XCircle, RotateCcw, ArrowLeft, ArrowRight, Delete } from "lucide-react";
import { remixAndRemember, setLastSignature, signatureOf } from "@/lib/retry-remix";
import { ConfettiBurst, SuccessCheck } from "@/components/micro-interactions";

export const Route = createFileRoute("/cbt")({
  head: () => ({
    meta: pageMeta({
      title: "JAMB CBT Simulator | Augur.edu",
      description: "Timed JAMB CBT practice with calculator, answer palette and instant marking.",
      path: "/cbt",
    }),
    links: canonical("/cbt"),
  }),
  component: CbtPage,
});

const DURATION = 15 * 60;

function fmt(s: number) {
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

const JAMB_SETS = QUIZ_SETS.filter((s) => s.board === "jamb");

function CbtPage() {
  const [setId, setSetId] = useState<string | null>(null);
  const [questions, setQuestions] = useState<GuestQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [marked, setMarked] = useState<Set<number>>(new Set());
  const [index, setIndex] = useState(0);
  const [left, setLeft] = useState(DURATION);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [calc, setCalc] = useState("0");
  const [calcOpen, setCalcOpen] = useState(false);
  const [attempt, setAttempt] = useState(1);

  const set = QUIZ_SETS.find((s) => s.id === setId) ?? null;

  const submit = (qs: GuestQuestion[] = questions, ans: Record<number, number> = answers, st: number | null = startedAt) => {
    if (submitted) return;
    setElapsed(st ? Math.min(DURATION, Math.round((Date.now() - st) / 1000)) : DURATION - left);
    setSubmitted(true);
  };

  useEffect(() => {
    if (!setId || submitted || startedAt === null) return;
    const t = setInterval(() => {
      setLeft((s) => {
        if (s <= 1) {
          clearInterval(t);
          submit(questions, answers, startedAt);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setId, submitted, startedAt]);

  const score = useMemo(() => questions.reduce((n, q, i) => n + (answers[i] === q.answer ? 1 : 0), 0), [questions, answers]);

  const start = (id: string) => {
    const target = QUIZ_SETS.find((s) => s.id === id) ?? null;
    if (!target) return;
    const qs = target.questions.slice(0, 10);
    setSetId(id);
    setQuestions(qs);
    setLastSignature(id, signatureOf(qs));
    setAnswers({});
    setMarked(new Set());
    setIndex(0);
    setLeft(DURATION);
    setStartedAt(Date.now());
    setSubmitted(false);
    setElapsed(0);
    setAttempt(1);
  };

  const retryNew = () => {
    if (!set) return;
    const fresh = remixAndRemember(set.id, set.questions, Math.min(10, set.questions.length));
    setQuestions(fresh);
    setAnswers({});
    setMarked(new Set());
    setIndex(0);
    setLeft(DURATION);
    setStartedAt(Date.now());
    setSubmitted(false);
    setAttempt((a) => a + 1);
  };

  const calcPress = (k: string) => {
    if (k === "C") { setCalc("0"); return; }
    if (k === "⌫") { setCalc((c) => (c.length <= 1 ? "0" : c.slice(0, -1))); return; }
    if (k === "=") {
      try {
        if (!/^[0-9+\-*/(). ]+$/.test(calc)) { setCalc("Error"); return; }
        // eslint-disable-next-line no-new-func
        const v = Function(`"use strict";return (${calc})`)();
        setCalc(String(Math.round(v * 1000000) / 1000000));
      } catch { setCalc("Error"); }
      return;
    }
    setCalc((c) => (c === "0" || c === "Error" ? k : c + k));
  };

  if (!setId) {
    return (
      <div className="relative min-h-screen bg-background text-foreground">
        <SiteHeader />
        <main className="mx-auto max-w-4xl px-4 sm:px-6 pt-16 pb-20">
          <div className="text-center">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-1.5 text-xs text-muted-foreground"><Timer className="h-3 w-3 text-primary" /> JAMB CBT simulator — timed mock</div>
            <h1 className="font-display text-4xl font-semibold md:text-5xl">JAMB CBT Simulator</h1>
            <p className="mx-auto mt-4 max-w-xl text-muted-foreground">Full computer-test feel: countdown timer, on-screen calculator, answer palette, mark-for-review and instant marking. Pick a JAMB subject to start — 10 questions in 15 minutes.</p>
          </div>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 md:grid-cols-3">
            {JAMB_SETS.map((s) => (
              <button key={s.id} onClick={() => start(s.id)} className="rounded-3xl border border-border bg-card p-5 text-left transition-colors hover:border-primary/40 min-h-[44px]">
                <span className="text-[11px] uppercase tracking-widest text-primary">JAMB · {s.questions.length} Qs · 15 min</span>
                <h2 className="mt-2 font-display text-lg font-semibold">{s.subject}</h2>
                <p className="mt-1 text-sm text-muted-foreground line-clamp-2">{s.description}</p>
              </button>
            ))}
          </div>
          <div className="mt-6 text-center">
            <Link to="/quiz" className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-border px-5 py-2.5 text-sm font-semibold">Back to Quiz</Link>
          </div>
        </main>
        <SiteFooter />
      </div>
    );
  }

  const q = questions[index];
  const chosen = answers[index];

  return (
    <div className="relative min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto max-w-4xl px-4 sm:px-6 pt-16 pb-20">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-border bg-card p-4">
          <div>
            <div className="text-xs uppercase tracking-widest text-primary">JAMB CBT · {set?.subject} · Attempt {attempt}</div>
            <h1 className="font-display text-xl font-semibold">{submitted ? "Results" : "Timed mock"}</h1>
          </div>
          {!submitted && (
            <div className="flex items-center gap-2">
              <span className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold ${left <= 60 ? "bg-rose-500/15 text-rose-500" : "bg-card border border-border"}`}><Timer className="h-4 w-4" /> {fmt(left)}</span>
              <button onClick={() => setCalcOpen((o) => !o)} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-border px-4 py-2 text-sm font-semibold"><Calculator className="h-4 w-4" /> Calc</button>
            </div>
          )}
        </div>

        {calcOpen && !submitted && (
          <div className="mt-4 rounded-3xl border border-border bg-card p-4">
            <div className="rounded-xl bg-background border border-border px-4 py-3 text-right font-display text-2xl break-all">{calc}</div>
            <div className="mt-3 grid grid-cols-4 gap-2">
              {["7","8","9","/","4","5","6","*","1","2","3","-","0",".","=","+"].map((k) => (
                <button key={k} onClick={() => calcPress(k)} className="min-h-[44px] rounded-xl border border-border bg-background font-semibold">{k}</button>
              ))}
              <button onClick={() => calcPress("C")} className="min-h-[44px] rounded-xl border border-border bg-amber-500/15 font-semibold col-span-2">C</button>
              <button onClick={() => calcPress("⌫")} className="min-h-[44px] rounded-xl border border-border bg-background font-semibold col-span-2 inline-flex items-center justify-center gap-1"><Delete className="h-4 w-4" /> Delete</button>
            </div>
          </div>
        )}

        {!submitted && q && (
          <>
            <div className="mt-4 rounded-3xl border border-border bg-card p-4">
              <div className="flex flex-wrap gap-1.5 justify-center">
                {questions.map((_, i) => {
                  const done = answers[i] !== undefined;
                  const isMarked = marked.has(i);
                  const isCur = i === index;
                  return (
                    <button key={i} onClick={() => setIndex(i)} aria-label={`Go to question ${i + 1}`} className={`min-h-[44px] min-w-[44px] rounded-xl border text-sm font-semibold ${isCur ? "border-primary bg-primary text-primary-foreground" : isMarked ? "border-amber-400 bg-amber-500/20" : done ? "border-emerald-500/60 bg-emerald-500/15" : "border-border bg-background"}`}>{i + 1}</button>
                  );
                })}
              </div>
              <div className="mt-2 flex flex-wrap justify-center gap-3 text-[11px] text-muted-foreground">
                <span>Answered green · Marked amber · Current violet</span>
              </div>
            </div>

            <section className="mt-4 rounded-3xl border border-border bg-card p-5">
              <div className="text-xs uppercase tracking-widest text-muted-foreground">Question {index + 1} of {questions.length} · {q.topic}</div>
              <h2 className="mt-2 text-lg font-medium leading-relaxed">{q.q}</h2>
              <div className="mt-4 space-y-2">
                {q.options.map((opt, i) => (
                  <button key={i} onClick={() => setAnswers((a) => ({ ...a, [index]: i }))} className={`w-full min-h-[44px] rounded-2xl border px-4 py-3 text-left text-sm ${chosen === i ? "border-primary bg-primary/10 font-semibold" : "border-border bg-background"}`}>{String.fromCharCode(65 + i)}. {opt}</button>
                ))}
              </div>
              <div className="mt-5 flex flex-wrap gap-2">
                <button disabled={index === 0} onClick={() => setIndex((i) => Math.max(0, i - 1))} className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-border px-4 py-2 text-sm font-semibold disabled:opacity-50"><ArrowLeft className="h-4 w-4" /> Prev</button>
                <button onClick={() => setMarked((m) => { const n = new Set(m); if (n.has(index)) n.delete(index); else n.add(index); return n; })} className={`inline-flex min-h-[44px] items-center gap-1 rounded-full border px-4 py-2 text-sm font-semibold ${marked.has(index) ? "border-amber-400 bg-amber-500/15" : "border-border"}`}><Flag className="h-4 w-4" /> {marked.has(index) ? "Unmark" : "Mark for review"}</button>
                {answers[index] !== undefined && <button onClick={() => setAnswers((a) => { const n = { ...a }; delete n[index]; return n; })} className="inline-flex min-h-[44px] items-center rounded-full border border-border px-4 py-2 text-sm font-semibold">Clear answer</button>}
                {index < questions.length - 1 ? (
                  <button onClick={() => setIndex((i) => Math.min(questions.length - 1, i + 1))} className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-primary text-primary-foreground px-4 py-2 text-sm font-semibold">Next <ArrowRight className="h-4 w-4" /></button>
                ) : (
                  <button onClick={() => submit()} className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-primary text-primary-foreground px-4 py-2 text-sm font-semibold"><CheckCircle2 className="h-4 w-4" /> Submit</button>
                )}
              </div>
              <button onClick={() => submit()} className="mt-3 w-full min-h-[44px] rounded-full border border-primary/50 text-primary font-semibold text-sm">Finish & see score now — {Object.keys(answers).length}/{questions.length} answered</button>
            </section>
          </>
        )}

        {submitted && (
          <section className="relative mt-4 overflow-hidden rounded-3xl border border-border bg-card p-5">
            <ConfettiBurst show={questions.length > 0 && score / questions.length >= 0.7} />
            {questions.length > 0 && score / questions.length >= 0.7 ? <SuccessCheck className="mb-3 h-10 w-10 text-emerald-500" /> : null}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-2xl font-semibold">Score: {score}/{questions.length}</h2>
              <span className="rounded-full border border-border px-3 py-1.5 text-xs">Time used {fmt(elapsed)} · Attempt {attempt}</span>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button onClick={retryNew} className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-primary text-primary-foreground px-5 py-2.5 text-sm font-semibold"><RotateCcw className="h-4 w-4" /> Retry with new questions</button>
              <button onClick={() => { setSetId(null); setQuestions([]); }} className="inline-flex min-h-[44px] items-center rounded-full border border-border px-5 py-2.5 text-sm font-semibold">Pick another subject</button>
              <Link to="/quiz" className="inline-flex min-h-[44px] items-center rounded-full border border-border px-5 py-2.5 text-sm font-semibold">Back to Quiz</Link>
            </div>
            <div className="mt-5 space-y-4">
              {questions.map((qq, i) => {
                const ok = answers[i] === qq.answer;
                return (
                  <div key={i} className={`rounded-2xl border p-4 ${ok ? "border-emerald-500/40" : "border-rose-500/40 augur-shake"}`} style={ok ? undefined : { animationDelay: `${Math.min(i, 8) * 70}ms` }}>
                    <div className="flex items-start gap-2 text-sm">
                      {ok ? <CheckCircle2 className="h-4 w-4 mt-0.5 text-emerald-500 shrink-0" /> : <XCircle className="h-4 w-4 mt-0.5 text-rose-500 shrink-0" />}
                      <div className="flex-1">
                        <p className="font-medium">{i + 1}. {qq.q}</p>
                        <p className="mt-1 text-muted-foreground">Correct: {String.fromCharCode(65 + qq.answer)}. {qq.options[qq.answer]}{answers[i] !== undefined && !ok ? ` · You picked: ${String.fromCharCode(65 + answers[i])}. ${qq.options[answers[i]]}` : ""}</p>
                        <p className="mt-1 text-muted-foreground">{qq.explanation}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
