import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/hooks/use-auth";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import {
  chooseQuestReward,
  getMyQuestDashboard,
  startQuestAttempt,
  submitQuestAttempt,
} from "@/lib/quests.functions";
import { dateKeyForLagos, type QuestKind, type QuestQuestionView } from "@/lib/quests";
import { ArrowLeft, Check, Crown, Loader2, Lock, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { ConfettiBurst, QuestionSkeleton, SuccessCheck } from "@/components/micro-interactions";

export const Route = createFileRoute("/quests/$kind")({
  component: QuestKindPage,
});

type AttemptView = {
  attemptId: string | null;
  plan: any;
  questions: QuestQuestionView[];
  existing?: boolean;
  status?: string;
  scorePercent?: number | null;
  blocked?: boolean;
  reason?: string;
  supported?: boolean;
};

function draftKey(questId: string, kind: QuestKind) {
  return `quest-draft:${questId}:${kind}`;
}

function QuestKindPage() {
  const { kind: rawKind } = Route.useParams();
  const kind: QuestKind | null = rawKind === "easy" || rawKind === "hard" ? rawKind : null;
  const { user } = useAuth();
  const startFn = useServerFn(startQuestAttempt);
  const submitFn = useServerFn(submitQuestAttempt);
  const rewardFn = useServerFn(chooseQuestReward);
  const dashboardFn = useServerFn(getMyQuestDashboard);
  const dateKey = useMemo(() => dateKeyForLagos(new Date()), []);
  const [attempt, setAttempt] = useState<AttemptView | null>(null);
  const [answers, setAnswers] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [notice, setNotice] = useState("");
  const [submitResult, setSubmitResult] = useState<any>(null);
  const [dashboard, setDashboard] = useState<any>(null);

  // Start (or continue) the quest as soon as the page opens.
  useEffect(() => {
    if (!user || !kind) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const result: any = await startFn({ data: { kind, dateKey } });
        if (cancelled) return;
        setAttempt(result);
        setNotice(result.reason && result.blocked ? String(result.reason) : "");
        if (result.supported === false) setNotice("Your points land the moment you finish — check your wallet after each quest.");
        // Restore a saved draft for this exact quest.
        const questId = String(result?.plan?.questId ?? `${kind}-${dateKey}`);
        try {
          const saved = window.localStorage.getItem(draftKey(questId, kind));
          if (saved) {
            const parsed = JSON.parse(saved) as number[];
            const n = Number(result?.questions?.length ?? 0);
            if (Array.isArray(parsed) && n > 0 && parsed.length === n) setAnswers(parsed);
          }
        } catch {}
        // Also refresh dashboard to know reward-pending state.
        try {
          const dash: any = await dashboardFn({ data: { dateKey } });
          if (!cancelled) setDashboard(dash);
        } catch {}
      } catch (e: any) {
        if (!cancelled) setNotice(e?.message ?? "Could not open this quest. Try again in a moment.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [user?.id, kind, dateKey]);

  // Keep the draft saved on this phone while answering.
  useEffect(() => {
    if (!attempt?.plan?.questId || !kind) return;
    try {
      window.localStorage.setItem(draftKey(String(attempt.plan.questId), kind), JSON.stringify(answers));
    } catch {}
  }, [answers, attempt?.plan?.questId, kind]);

  const pick = (qi: number, oi: number) => {
    if (submitResult) return;
    setAnswers((prev) => {
      const next = prev.length === attempt?.questions.length ? [...prev] : Array.from({ length: attempt?.questions.length ?? 0 }, () => -1);
      next[qi] = oi;
      return next;
    });
  };

  const answeredCount = answers.filter((v) => v >= 0).length;
  const total = attempt?.questions.length ?? 0;

  const submit = async () => {
    if (!kind || !attempt) return;
    if (answers.length !== total || answeredCount !== total) {
      setNotice(`Answer all ${total} questions first (${answeredCount}/${total} answered).`);
      return;
    }
    setWorking(true);
    setNotice("");
    try {
      const result: any = await submitFn({ data: { kind, dateKey, answers } });
      setSubmitResult(result);
      if (!result.blocked && result.supported !== false) {
        if (Number(result.pointsAwarded ?? 0) > 0) toast.success(`+${Number(result.pointsAwarded).toLocaleString()} note points added to your wallet.`);
        else if (result.premiumAwarded) toast.success("Premium for one month is active.");
        else if (result.passed || result.awarded) toast.success("Quest complete — reward added to your wallet.");
      }
      if (result.supported === false) setNotice("Your points land the moment you finish — check your wallet after each quest.");
      else if (result.blocked) setNotice(String(result.reason ?? "This run was blocked."));
      else setNotice(String(result.reason ?? ""));
      try {
        const dash: any = await dashboardFn({ data: { dateKey } });
        setDashboard(dash);
      } catch {}
      // Clear the draft once a result exists.
      try { window.localStorage.removeItem(draftKey(String(attempt.plan.questId), kind)); } catch {}
    } catch (e: any) {
      setNotice(e?.message ?? "Could not check this quest. Your answers were not rewarded.");
    } finally {
      setWorking(false);
    }
  };

  const chooseReward = async (choice: "points" | "premium") => {
    setWorking(true);
    try {
      const result: any = await rewardFn({ data: { dateKey, choice } });
      setSubmitResult({ ...(submitResult ?? {}), ...result });
      if (!result.blocked && result.supported !== false) {
        toast.success(choice === "points" ? "5,000 note points added to your wallet." : "Premium for one month is active.");
      }
      setNotice(String(result.reason ?? ""));
      try { const dash: any = await dashboardFn({ data: { dateKey } }); setDashboard(dash); } catch {}
    } catch (e: any) {
      setNotice(e?.message ?? "Could not add that reward. Try again.");
    } finally {
      setWorking(false);
    }
  };

  if (!kind) {
    return (
      <>
        <SiteHeader />
        <main className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6">
          <p className="text-sm font-semibold">That quest is not right.</p>
          <Link to="/quests" search={{ claim: undefined }} className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-bold">
            <ArrowLeft className="h-4 w-4" /> Back to quests
          </Link>
        </main>
        <SiteFooter />
      </>
    );
  }

  const plan = attempt?.plan;
  const status = attempt?.status;
  const finished = status && status !== "in_progress";
  const hardRow = dashboard?.attempts?.hard;
  const needsRewardPick = (kind === "hard" && hardRow?.status === "reward_pending") || Boolean(submitResult?.chooseReward);

  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6">
        <Link to="/quests" search={{ claim: undefined }} className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-semibold">
          <ArrowLeft className="h-4 w-4" /> All quests
        </Link>

        <div className="mt-4 rounded-3xl border border-violet-500/25 bg-card p-5 shadow-sm sm:p-7">
          <p className="text-xs font-bold uppercase tracking-widest text-primary">
            {kind === "hard" ? "Very hard quest" : "Easy quest"}
            {plan ? ` · ${plan.board.toUpperCase()} · ${plan.subject}` : ""}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">
            {plan ? `Answer all ${plan.questionCount} questions` : "Your quest questions"}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {plan
              ? `Score ${plan.thresholdPercent}% or more. ${plan.message} Your score is checked by the server — you see it the moment you submit.`
              : "Opening your quest…"}
          </p>
          <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-muted px-3 py-1.5 text-xs font-semibold">
            <Lock className="h-3.5 w-3.5 text-primary" /> Note points only — not cash, never withdrawable.
          </p>

          {!user && (
            <p className="mt-4 text-sm text-muted-foreground">Sign in to play today&apos;s quest.</p>
          )}

          {user && loading && (
            <div className="mt-6 space-y-3">
              <p className="sr-only">Opening your quest…</p>
              <QuestionSkeleton count={2} />
            </div>
          )}

          {user && !loading && (!attempt || attempt.questions.length === 0) && (
            <p className="mt-6 text-sm text-muted-foreground">{notice || "This quest could not be opened. Go back to All quests and try again."}</p>
          )}

          {user && attempt && attempt.questions.length > 0 && (
            <>
              {(finished && !submitResult) && (
                <div className="mt-4 rounded-2xl border border-border bg-muted/70 p-4 text-sm">
                  <p className="font-bold">This quest is already {status === "rewarded" ? "done" : status === "reward_pending" ? "waiting for your reward" : "finished"}.</p>
                  {attempt.scorePercent != null && <p className="mt-1 text-muted-foreground">Server score: {attempt.scorePercent}%</p>}
                  <p className="mt-1 text-muted-foreground">Retakes never earn extra rewards.</p>
                </div>
              )}

              <div className="mt-5 space-y-4">
                {attempt.questions.map((question, qi) => (
                  <fieldset key={qi} className="rounded-2xl border border-border p-4">
                    <legend className="px-1 text-xs font-bold uppercase tracking-widest text-muted-foreground">Question {qi + 1} · {question.topic}</legend>
                    <p className="font-semibold leading-relaxed">{question.q}</p>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {question.options.map((option, oi) => (
                        <button
                          key={oi}
                          type="button"
                          disabled={Boolean(submitResult) || Boolean(finished)}
                          onClick={() => pick(qi, oi)}
                          className={`min-h-[44px] rounded-2xl border px-4 py-3 text-left text-sm font-medium ${answers[qi] === oi ? "border-primary bg-primary/10" : "border-border hover:border-primary/40"}`}
                        >
                          <span className="mr-2 font-bold text-muted-foreground">{String.fromCharCode(65 + oi)}.</span>{option}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                ))}
              </div>

              {!submitResult && !finished && (
                <button
                  type="button"
                  disabled={working || answers.length !== total || answeredCount !== total}
                  onClick={() => void submit()}
                  className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-bold text-primary-foreground disabled:opacity-60"
                >
                  {working ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                  Check my answers ({answeredCount}/{total})
                </button>
              )}

              {submitResult && (
                <div className="relative mt-5 overflow-hidden rounded-2xl border border-border bg-muted/70 p-4">
                  <ConfettiBurst show={Boolean(submitResult.passed || submitResult.awarded) && !submitResult.blocked} />
                  {Boolean(submitResult.passed || submitResult.awarded) && !submitResult.blocked ? <SuccessCheck className="mb-2 h-10 w-10 text-emerald-500" /> : null}
                  <p className="text-lg font-bold">{submitResult.blocked ? "This run was blocked." : submitResult.passed ? "Well done!" : submitResult.awarded ? "Reward added!" : "Good try."}</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {submitResult.scorePercent != null ? `Server score: ${submitResult.scorePercent}%` : ""}
                    {submitResult.pointsAwarded ? ` · +${Number(submitResult.pointsAwarded).toLocaleString()} note points` : ""}
                    {submitResult.reason ? ` · ${submitResult.reason}` : ""}
                  </p>
                  {submitResult.bonusAwarded && <p className="mt-2 text-sm font-semibold text-emerald-600 dark:text-emerald-300">7-day streak bonus added: 250 note points.</p>}
                  {submitResult.premiumAwarded && <p className="mt-2 text-sm font-semibold text-emerald-600 dark:text-emerald-300">Premium for one month is active.</p>}
                  {needsRewardPick && !submitResult.awarded && !submitResult.blocked && (
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      <button type="button" disabled={working} onClick={() => void chooseReward("points")} className="min-h-[44px] rounded-full bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground">
                        Take 5,000 note points
                      </button>
                      <button type="button" disabled={working} onClick={() => void chooseReward("premium")} className="min-h-[44px] rounded-full border border-primary/50 bg-primary/10 px-4 py-2.5 text-sm font-bold text-primary">
                        Premium for one month
                      </button>
                    </div>
                  )}
                  <Link to="/quests" search={{ claim: undefined }} className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-full border border-border bg-background px-4 py-2.5 text-sm font-semibold">
                    <RotateCcw className="h-4 w-4" /> Back to quests
                  </Link>
                </div>
              )}

              {needsRewardPick && !submitResult && (
                <div className="mt-4 rounded-2xl border border-primary/30 bg-primary/5 p-4">
                  <p className="flex items-center gap-2 text-sm font-bold"><Crown className="h-4 w-4 text-primary" /> You passed the very hard quest — pick your reward.</p>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    <button type="button" disabled={working} onClick={() => void chooseReward("points")} className="min-h-[44px] rounded-full bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground">Take 5,000 note points</button>
                    <button type="button" disabled={working} onClick={() => void chooseReward("premium")} className="min-h-[44px] rounded-full border border-primary/50 bg-primary/10 px-4 py-2.5 text-sm font-bold text-primary">Premium for one month</button>
                  </div>
                </div>
              )}
            </>
          )}

          {notice && <p className="mt-3 rounded-2xl bg-muted px-4 py-3 text-sm font-semibold text-foreground">{notice}</p>}
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
