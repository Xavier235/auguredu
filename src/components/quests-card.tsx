import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/hooks/use-auth";
import {
  chooseQuestReward,
  getMyQuestDashboard,
} from "@/lib/quests.functions";
import {
  dateKeyForLagos,
  getQuestPlan,
  lockedWalletText,
  streakBonusNote,
} from "@/lib/quests";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Crown, Flame, Loader2, Lock, Medal, Coins } from "lucide-react";
import { toast } from "sonner";

type Dashboard = {
  supported: boolean;
  dateKey: string;
  attempts?: Record<string, any>;
  streak?: { currentDays?: number; bestDays?: number; bonusPoints?: number };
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
  const rewardFn = useServerFn(chooseQuestReward);
  const dateKey = useMemo(() => dateKeyForLagos(new Date()), []);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [notice, setNotice] = useState("");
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
  const needsRewardPick = hardRow?.status === "reward_pending";

  const chooseReward = async (choice: "points" | "premium") => {
    setWorking(true);
    try {
      const result: any = await rewardFn({ data: { dateKey, choice } });
      setRewardResult(String(result.reason ?? ""));
      if (result.blocked || result.supported === false) setNotice(String(result.reason ?? ""));
      else toast.success(choice === "points" ? "5,000 note points in your wallet." : "Premium for one month is active.");
      void refresh();
    } catch (e: any) {
      setNotice(e?.message ?? "Could not add that reward. Try again.");
    } finally {
      setWorking(false);
    }
  };

  if (!user) return null;

  const startLabel = (row: any, kind: "easy" | "hard") =>
    row?.status === "in_progress"
      ? `Continue ${kind === "hard" ? "hard" : "easy"} quest`
      : row?.status === "rewarded"
        ? kind === "hard" ? "Hard reward claimed" : "Easy reward done"
        : `Start ${kind === "hard" ? "hard" : "easy"} quest`;

  return (
    <section aria-label="Daily quests" className="mx-auto w-full max-w-7xl px-4 pt-6 sm:px-6">
      <div data-augur-tilt="" className={`${cardBox} border-violet-500/25`}>
        <div className="augur-depth-mid flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-widest text-primary">Daily quests</p>
            <h2 className="mt-1 text-2xl font-bold">Easy points first. Very hard quest = big reward.</h2>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              Finish an easy quest for note points. Finish today&apos;s very hard quest, then pick <strong>5,000 note points or Premium for one month</strong>. The reward lands in your wallet right away.
            </p>
          </div>
          <div className="augur-depth-front flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs font-semibold">
              <Flame className="h-3.5 w-3.5 text-orange-500" /> {dashboard?.streak?.currentDays ?? 0} day streak
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs font-semibold">
              <Medal className="h-3.5 w-3.5 text-amber-500" /> Level: {(dashboard?.streak?.currentDays ?? 0) >= 7 ? "Super Star" : (dashboard?.streak?.currentDays ?? 0) >= 3 ? "Rising Star" : "Beginner"}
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
                <p className="mt-2 text-xs text-muted-foreground">Questions are on their own page, so you can see them clearly. Your answers save on this phone if you leave and come back.</p>
                <Link
                  to="/quests/$kind" search={{ claim: undefined }}
                  params={{ kind: "easy" }}
                  className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-bold text-primary-foreground"
                >
                  {startLabel(easyRow, "easy")} <ArrowRight className="h-4 w-4" />
                </Link>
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
                  <Link
                    to="/quests/$kind" search={{ claim: undefined }}
                    params={{ kind: "hard" }}
                    className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-bold text-primary-foreground"
                  >
                    {startLabel(hardRow, "hard")} <ArrowRight className="h-4 w-4" />
                  </Link>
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
                {dashboard?.leaderboard && dashboard.leaderboard.length > 0 ? (
                  <ol className="mt-3 space-y-2">
                    {dashboard.leaderboard!.map((row) => (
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
          <Link to="/quests" search={{ claim: undefined }} className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-primary/40 bg-primary/10 px-4 py-2 text-sm font-bold text-primary">
            Open your full quest page <ArrowRight className="h-4 w-4" />
          </Link>
          <Link to="/beat-augur" className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-border bg-background px-4 py-2 text-sm font-semibold text-foreground">
            Beat Augur AI — You can&apos;t beat me <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
