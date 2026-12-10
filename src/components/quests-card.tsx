import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/hooks/use-auth";
import {
  chooseQuestReward,
  getMyQuestDashboard,
  startQuestAttempt,
  submitQuestAttempt,
} from "@/lib/quests.functions";
import {
  dateKeyForLagos,
  getQuestPlan,
  lockedWalletText,
  streakBonusNote,
  type QuestKind,
  type QuestQuestionView,
} from "@/lib/quests";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Check, Crown, Flame, Loader2, Lock, Medal, Coins, RotateCcw, X } from "lucide-react";

type Dashboard = {
  supported: boolean;
  dateKey: string;
  attempts?: Record<string, any>;
  streak?: { currentDays: number; bestDays: number; bonusPoints: number };
  stageLabel?: string;
  adaptationNote?: string;
  plans?: { easy?: any; hard?: any };
  leaderboard?: Array<{
    rank: number;
    name: string;
    completedQuests: number;
    points: number;
    isYou?: boolean;
    userId?: string;
  }>;
};

type AttemptView = {
  attemptId: string | null;
  plan: ReturnType<typeof getQuestPlan>;
  questions: QuestQuestionView[];
  existing?: boolean;
  status?: string;
  scorePercent?: number | null;
  blocked?: boolean;
  reason?: string;
};

const cardBox = "rounded-3xl border border-border bg-card p-5 text-card-foreground shadow-sm";

function StatusChip({ row }: { row: any }) {
  if (!row) return <span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold text-muted-foreground">Not started</span>;
  if (row.status === "quarantined") return <span className="rounded-full bg-destructive/10 px-3 py-1 text-xs font-semibold text-destructive">Blocked</span>;
  if (row.status === "rewarded") return <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">Done</span>;
  if (row.status === "reward_pending") return <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">Pick your reward</span>;
  if (row.status === "submitted") return row.score_pct >= (row.quest_kind === "hard" ? 90 : 70)
    ? <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">{row.score_pct}% passed</span>
    : <span className="rounded-full bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-700 dark:text-amber-300">{row.score_pct}% — try tomorrow</span>;
  return <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">In progress</span>;
}

export function QuestsCard() {
  const { user } = useAuth();
  const dashboardFn = useServerFn(getMyQuestDashboard);
  const startFn = useServerFn(startQuestAttempt);
  const submitFn = useServerFn(submitQuestAttempt);
  const rewardFn = useServerFn(chooseQuestReward);
  const dateKey = useMemo(() => dateKeyForLagos(new Date()), []);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeKind, setActiveKind] = useState<QuestKind | null>(null);
  const [attempt, setAttempt] = useState<AttemptView | null>(null);
  const [answers, setAnswers] = useState<number[]>([]);
  const [working, setWorking] = useState(false);
  const [notice, setNotice] = useState("");
  const [submitResult, setSubmitResult] = useState<any>(null);
  const [rewardResult, setRewardResult] = useState("");

  const easyPlan = (dashboard?.plans?.easy ?? getQuestPlan("easy", dateKey)) as ReturnType<typeof getQuestPlan>;
  const hardPlan = (dashboard?.plans?.hard ?? getQuestPlan("hard", dateKey)) as ReturnType<typeof getQuestPlan>;

  const refresh = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const next = (await dashboardFn({ data: { dateKey } })) as Dashboard;
      setDashboard(next);
    } catch {
      setDashboard({ supported: false, dateKey, attempts: {}, streak: { currentDays: 0, bestDays: 0, bonusPoints: 250 }, leaderboard: [] });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
  }, [user?.id, dateKey]);

  const easyRow = dashboard?.attempts?.easy;
  const hardRow = dashboard?.attempts?.hard;
  const doneCount = [easyRow, hardRow].filter((row) => row && ["rewarded", "submitted", "reward_pending"].includes(row.status)).length;
  const progress = Math.round((doneCount / 2) * 100);
  const canStart = dashboard?.supported === true;

  const start = async (kind: QuestKind) => {
    setWorking(true);
    setNotice("");
    setSubmitResult(null);
    setRewardResult("");
    try {
      const result: any = await startFn({ data: { kind, dateKey } });
      if (!result.supported) {
        setNotice("Your points land the moment you finish — check your wallet after each quest.");
        return;
      }
      setActiveKind(kind);
      setAttempt(result as AttemptView);
      setAnswers([]);
      if (result.blocked || result.reason) setNotice(String(result.reason ?? ""));
      const existing = result.existing;
      if (existing && result.status && result.status !== "in_progress") {
        setNotice("This quest is already finished. Retakes never earn rewards.");
      }
    } catch (e: any) {
      setNotice(e?.message ?? "Could not open this quest. Try again in a moment.");
    } finally {
      setWorking(false);
    }
  };

  const submit = async () => {
    if (!activeKind || !attempt) return;
    if (answers.length !== attempt.questions.length) {
      setNotice(`Answer all ${attempt.questions.length} questions first.`);
      return;
    }
    setWorking(true);
    setNotice("");
    try {
      const result: any = await submitFn({ data: { kind: activeKind, dateKey, answers } });
      setSubmitResult(result);
      if (result.supported === false) setNotice("Your points land the moment you finish — check your wallet after each quest.");
      else if (result.blocked) setNotice(String(result.reason ?? "This run was blocked."));
      else setNotice(String(result.reason ?? ""));
      void refresh();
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
      setRewardResult(String(result.reason ?? ""));
      if (result.blocked || result.supported === false) setNotice(String(result.reason ?? ""));
      void refresh();
      if (result.awarded) setActiveKind(null);
    } catch (e: any) {
      setNotice(e?.message ?? "Could not add that reward. Try again.");
    } finally {
      setWorking(false);
    }
  };

  if (!user) return null;

  const needsRewardPick = hardRow?.status === "reward_pending" || (submitResult?.chooseReward && activeKind === "hard");

  return (
    <section aria-label="Daily quests" className="mx-auto w-full max-w-7xl px-4 pt-6 sm:px-6">
      <div className={`${cardBox} border-violet-500/25`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-widest text-primary">Daily quests</p>
            <h2 className="mt-1 text-2xl font-bold">Easy points first. Very hard quest = big reward.</h2>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              Finish an easy quest for note points. Finish today&apos;s very hard quest, then pick <strong>5,000 note points or Premium for one month</strong>. The reward lands in your wallet right away.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs font-semibold">
              <Flame className="h-3.5 w-3.5 text-orange-500" /> {dashboard?.streak?.currentDays ?? 0} day streak
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs font-semibold">
              <Medal className="h-3.5 w-3.5 text-amber-500" /> Level: {dashboard?.streak?.currentDays >= 7 ? "Super Star" : dashboard?.streak?.currentDays >= 3 ? "Rising Star" : "Beginner"}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs font-semibold">
              <Lock className="h-3.5 w-3.5 text-primary" /> Note points only, never cash
            </span>
          </div>
        </div>

        <div className="mt-4">
          <div className="flex justify-between text-xs font-semibold text-muted-foreground">
            <span>{doneCount}/2 quests done today</span>
            <span>{progress}%</span>
          </div>
          <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-muted" aria-label={`${progress}% of today's quests done`}>
            <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${progress}%` }} />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">{streakBonusNote()} {lockedWalletText()}</p>
          {dashboard?.adaptationNote && <p className="mt-2 text-xs font-semibold text-primary">{dashboard.adaptationNote}</p>}
        </div>

        {loading ? (
          <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading today&apos;s quests…</p>
        ) : dashboard?.supported === false ? (
          <div className="mt-4 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-200">
            Your points land the moment you finish — check your wallet after each quest.
          </div>
        ) : (
          <>
            <div className="mt-4 grid gap-3 lg:grid-cols-2">
              <article className="rounded-2xl border border-border bg-background/60 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-500"><Coins className="h-5 w-5" /></span>
                    <div>
                      <h3 className="text-base font-bold">Easy daily quest</h3>
                      <p className="text-xs text-muted-foreground">{easyPlan.board.toUpperCase()} · {easyPlan.subject}</p>
                    </div>
                  </div>
                  <StatusChip row={easyRow} />
                </div>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">Score {easyPlan.thresholdPercent}% or more for <strong>{easyPlan.pointsReward} note points</strong>. You can only earn it once today.</p>
                <button
                  type="button"
                  disabled={working || !canStart || easyRow?.status === "rewarded"}
                  onClick={() => void start("easy")}
                  className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-bold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {working ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  {easyRow?.status === "in_progress" ? "Continue easy quest" : easyRow?.status === "rewarded" ? "Easy reward done" : "Start easy quest"} <ArrowRight className="h-4 w-4" />
                </button>
                {easyRow?.points_awarded > 0 && <p className="mt-2 text-xs font-semibold text-emerald-600 dark:text-emerald-300">You got {easyRow.points_awarded.toLocaleString()} note points.</p>}
              </article>

              <article className="rounded-2xl border border-violet-500/30 bg-violet-500/[0.06] p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-500"><Crown className="h-5 w-5" /></span>
                    <div>
                      <h3 className="text-base font-bold">Very hard daily quest</h3>
                      <p className="text-xs text-muted-foreground">{hardPlan.board.toUpperCase()} · {hardPlan.subject} · changes daily</p>
                    </div>
                  </div>
                  <StatusChip row={hardRow} />
                </div>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">Score {hardPlan.thresholdPercent}% or more. Then choose <strong>5,000 note points</strong> or <strong>Premium for one month</strong>. Only one top reward per month.</p>
                {needsRewardPick ? (
                  <div className="mt-4 grid gap-2 sm:grid-cols-2">
                    <button type="button" disabled={working} onClick={() => void chooseReward("points")} className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground disabled:opacity-60">
                      Take 5,000 note points
                    </button>
                    <button type="button" disabled={working} onClick={() => void chooseReward("premium")} className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-primary/50 bg-primary/10 px-4 py-2.5 text-sm font-bold text-primary disabled:opacity-60">
                      Premium for one month
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={working || !canStart || hardRow?.status === "rewarded"}
                    onClick={() => void start("hard")}
                    className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-bold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {working ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    {hardRow?.status === "in_progress" ? "Continue hard quest" : hardRow?.status === "rewarded" ? "Hard reward claimed" : "Start hard quest"} <ArrowRight className="h-4 w-4" />
                  </button>
                )}
                {hardRow?.points_awarded > 0 && <p className="mt-2 text-xs font-semibold text-emerald-600 dark:text-emerald-300">You got {hardRow.points_awarded.toLocaleString()} note points.</p>}
                {rewardResult && <p className="mt-2 text-xs font-semibold text-emerald-600 dark:text-emerald-300">{rewardResult}</p>}
              </article>
            </div>

            <div className="mt-4 grid gap-3 lg:grid-cols-[1fr_0.9fr]">
              <div className="rounded-2xl border border-border bg-background/60 p-4">
                <p className="text-sm font-bold">Next quest hint</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {doneCount === 0 ? "Start with the easy quest. It gives 100 note points and keeps your streak alive." : doneCount === 1 ? "Good work — the very hard quest is next. Score 90% to unlock the big reward choice." : "Both quests are done for today. Come back tomorrow for a new hard quest."}
                </p>
                <p className="mt-2 text-xs text-muted-foreground">Retakes never earn extra rewards. Suspicious or too-fast runs are blocked, get no reward, and raise a security alert.</p>
              </div>
              <div className="rounded-2xl border border-border bg-background/60 p-4">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-bold">This week&apos;s quest leaderboard</p>
                  <span className="rounded-full bg-muted px-3 py-1 text-[11px] font-semibold text-muted-foreground">Top 5 finishers</span>
                </div>
                {dashboard.leaderboard && dashboard.leaderboard.length > 0 ? (
                  <ol className="mt-3 space-y-2">
                    {dashboard.leaderboard.map((row) => (
                      <li key={row.userId ?? row.rank} className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-sm ${row.isYou ? "bg-primary/10 font-bold text-primary" : "bg-muted/70"}`}>
                        <span className="min-w-0 truncate">#{row.rank} {row.name}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">{row.completedQuests} quests · {row.points.toLocaleString()} pts</span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="mt-2 text-sm text-muted-foreground">No quest finishers yet this week. Be the first.</p>
                )}
              </div>
            </div>
          </>
        )}

        {notice && <p className="mt-3 rounded-2xl bg-muted px-4 py-3 text-sm font-semibold text-foreground">{notice}</p>}

        <div className="mt-3 flex flex-wrap gap-2">
          <Link to="/quests" className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-primary/40 bg-primary/10 px-4 py-2 text-sm font-bold text-primary">
            Open your full quest page <ArrowRight className="h-4 w-4" />
          </Link>
          <Link to="/beat-augur" className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-border bg-background px-4 py-2 text-sm font-semibold text-foreground">
            Beat Augur AI \u2014 You can\u2019t beat me <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {activeKind && attempt && (
          <div className="mt-4 rounded-2xl border border-primary/30 bg-background/80 p-4 sm:p-5" role="dialog" aria-label={`${activeKind} quest`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-primary">{activeKind === "hard" ? "Very hard quest" : "Easy quest"} · {attempt.plan.subject}</p>
                <h3 className="mt-1 text-xl font-bold">Answer all {attempt.questions.length} questions</h3>
                <p className="mt-1 text-sm text-muted-foreground">Your answers are checked by the server. Your score is never taken from this screen.</p>
              </div>
              <button type="button" aria-label="Close quest" onClick={() => setActiveKind(null)} className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border text-foreground"><X className="h-5 w-5" /></button>
            </div>

            <div className="mt-4 space-y-4">
              {attempt.questions.map((question, qi) => (
                <fieldset key={qi} className="rounded-2xl border border-border p-4">
                  <legend className="px-1 text-xs font-bold uppercase tracking-widest text-muted-foreground">Question {qi + 1} · {question.topic}</legend>
                  <p className="font-semibold leading-relaxed">{question.q}</p>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {question.options.map((option, oi) => (
                      <button
                        key={oi}
                        type="button"
                        disabled={!!submitResult}
                        onClick={() => setAnswers((prev) => { const next = [...prev]; next[qi] = oi; return next; })}
                        className={`min-h-[44px] rounded-2xl border px-4 py-3 text-left text-sm font-medium ${answers[qi] === oi ? "border-primary bg-primary/10" : "border-border hover:border-primary/40"}`}
                      >
                        <span className="mr-2 font-bold text-muted-foreground">{String.fromCharCode(65 + oi)}.</span>{option}
                      </button>
                    ))}
                  </div>
                </fieldset>
              ))}
            </div>

            {!submitResult && attempt.status === "in_progress" ? (
              <button type="button" disabled={working || answers.length !== attempt.questions.length} onClick={() => void submit()} className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-bold text-primary-foreground disabled:opacity-60">
                {working ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Submit answers ({answers.length}/{attempt.questions.length})
              </button>
            ) : null}

            {submitResult && (
              <div className="mt-5 rounded-2xl border border-border bg-muted/70 p-4">
                <p className="text-lg font-bold">{submitResult.blocked ? "This run was blocked." : submitResult.passed ? "Well done!" : "Good try."}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {submitResult.scorePercent != null ? `Server score: ${submitResult.scorePercent}%` : ""}
                  {submitResult.pointsAwarded ? ` · +${Number(submitResult.pointsAwarded).toLocaleString()} note points` : ""}
                  {submitResult.reason ? ` · ${submitResult.reason}` : ""}
                </p>
                {submitResult.chooseReward && (
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    <button type="button" disabled={working} onClick={() => void chooseReward("points")} className="min-h-[44px] rounded-full bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground">5,000 note points</button>
                    <button type="button" disabled={working} onClick={() => void chooseReward("premium")} className="min-h-[44px] rounded-full border border-primary/50 bg-primary/10 px-4 py-2.5 text-sm font-bold text-primary">Premium for one month</button>
                  </div>
                )}
                {submitResult.bonusAwarded && <p className="mt-2 text-sm font-semibold text-emerald-600 dark:text-emerald-300">7-day streak bonus added: 250 note points.</p>}
                <button type="button" onClick={() => setActiveKind(null)} className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-full border border-border bg-background px-4 py-2.5 text-sm font-semibold"><RotateCcw className="h-4 w-4" /> Back to quests</button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
