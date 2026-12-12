import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/hooks/use-auth";
import { chooseQuestReward, getMyQuestDashboard } from "@/lib/quests.functions";
import { dateKeyForLagos, getQuestPlan, lockedWalletText } from "@/lib/quests";
import { QuestsCard } from "@/components/quests-card";
import { ArrowLeft, Check, Coins, Crown, Loader2, Lock } from "lucide-react";
import { toast } from "sonner";
import { ConfettiBurst } from "@/components/micro-interactions";

type Dashboard = {
  supported: boolean;
  dateKey: string;
  attempts?: Record<string, any>;
  plans?: { easy?: any; hard?: any };
};

const box = "rounded-3xl border border-violet-500/30 bg-card p-5 text-card-foreground shadow-sm sm:p-7";

export function QuestRewardClaim({ onClose }: { onClose: () => void }) {
  const { user } = useAuth();
  const dashboardFn = useServerFn(getMyQuestDashboard);
  const rewardFn = useServerFn(chooseQuestReward);
  const dateKey = useMemo(() => dateKeyForLagos(new Date()), []);
  const fallbackPlan = useMemo(() => getQuestPlan("hard", dateKey), [dateKey]);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const hardPlan = dashboard?.plans?.hard ?? fallbackPlan;
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [notice, setNotice] = useState("");
  const [result, setResult] = useState<any>(null);
  const [locked, setLocked] = useState(false);

  const refresh = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const next = (await dashboardFn({ data: { dateKey } })) as Dashboard;
      setDashboard(next);
    } catch {
      setDashboard({ supported: false, dateKey, attempts: {} });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
  }, [user?.id, dateKey]);

  const hardRow = dashboard?.attempts?.hard;
  const alreadyClaimed = hardRow?.status === "rewarded" || Boolean(result?.awarded || result?.idempotent);
  const pending = hardRow?.status === "reward_pending" && !result;

  const choose = async (choice: "points" | "premium") => {
    if (locked || working) return;
    setWorking(true);
    setNotice("");
    try {
      const next: any = await rewardFn({ data: { dateKey, choice } });
      setResult(next);
      if (!next.blocked && next.supported !== false) {
        toast.success(choice === "points" ? "5,000 note points added to your wallet." : "Premium for one month is active.");
      }
      setLocked(true);
      setNotice(String(next.reason ?? ""));
      void refresh();
    } catch (e: any) {
      setNotice(e?.message ?? "Could not add that reward. Try again.");
    } finally {
      setWorking(false);
    }
  };

  return (
    <>
    <section aria-label="Claim your reward" className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
      <button
        type="button"
        onClick={onClose}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-semibold text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Back to home
      </button>

      <div className={`${box} mt-4`}>
        <p className="text-xs font-bold uppercase tracking-widest text-primary">Inside AugurEdu</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">Claim your reward</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          You passed today&apos;s very hard quest: {hardPlan.board.toUpperCase()} · {hardPlan.subject}. Score needed: {hardPlan.thresholdPercent}%.
          Pick one reward. Once it lands, this reward is done — it cannot be claimed twice.
        </p>
        <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-muted px-3 py-1.5 text-xs font-semibold">
          <Lock className="h-3.5 w-3.5 text-primary" /> {lockedWalletText()}
        </p>

        {loading ? (
          <p className="mt-6 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading your reward…</p>
        ) : dashboard?.supported === false ? (
          <div className="mt-6 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-200">
            Your points land the moment you finish — check your wallet after each quest. Your quest result is safe.
          </div>
        ) : alreadyClaimed ? (
          <div className="relative mt-6 overflow-hidden rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5" aria-live="polite">
            <ConfettiBurst show />
            <div className="flex items-start gap-3">
              <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"><Check className="h-5 w-5" /></span>
              <div>
                <h2 className="text-xl font-bold">Already claimed</h2>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  {hardRow?.reward_choice === "premium"
                    ? "Premium for one month is active on your account."
                    : hardRow?.reward_choice === "points"
                      ? "Your note points are in your wallet. They cannot be withdrawn as cash."
                      : "This hard-quest reward was already saved once. No duplicate reward was paid."}
                </p>
                {Number(hardRow?.points_awarded ?? result?.pointsAwarded ?? 0) > 0 && (
                  <p className="mt-2 text-sm font-bold text-emerald-600 dark:text-emerald-300">
                    You received {Number(hardRow?.points_awarded ?? result?.pointsAwarded).toLocaleString()} note points.
                  </p>
                )}
              </div>
            </div>
          </div>
        ) : pending ? (
          <>
            <div className="mt-6 grid gap-3 md:grid-cols-2" aria-label="Choose one reward">
              <article className="rounded-2xl border border-border bg-background/70 p-5">
                <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-500"><Coins className="h-6 w-6" /></span>
                <h2 className="mt-3 text-xl font-bold">5,000 note points</h2>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">Best for buying notes in the marketplace. Note points only — never cash, never in the seller Naira wallet.</p>
                <button
                  type="button"
                  disabled={working || locked || !user}
                  onClick={() => void choose("points")}
                  className="mt-4 inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-primary px-5 py-3 text-sm font-bold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {working ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Take 5,000 note points
                </button>
              </article>

              <article className="rounded-2xl border border-primary/40 bg-primary/[0.06] p-5">
                <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/15 text-primary"><Crown className="h-6 w-6" /></span>
                <h2 className="mt-3 text-xl font-bold">Premium for one month</h2>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">Best for unlocking every Premium tool for 30 days. It starts right away.</p>
                <button
                  type="button"
                  disabled={working || locked || !user}
                  onClick={() => void choose("premium")}
                  className="mt-4 inline-flex min-h-[48px] w-full items-center justify-center rounded-full border border-primary/50 bg-primary/10 px-5 py-3 text-sm font-bold text-primary disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {working ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Premium for one month
                </button>
              </article>
            </div>
            <p className="mt-4 text-xs font-semibold text-muted-foreground">One choice only. After you tap, this screen locks so the same reward cannot be claimed twice.</p>
          </>
        ) : (
          <div className="mt-6 rounded-2xl border border-border bg-muted/70 p-5">
            <h2 className="text-lg font-bold">No reward is waiting right now</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">Finish today&apos;s very hard quest with {hardPlan.thresholdPercent}% or more, and your reward screen will appear here.</p>
          </div>
        )}

        {notice && (
          <p aria-live="polite" className="mt-4 rounded-2xl bg-muted px-4 py-3 text-sm font-semibold text-foreground">{notice}</p>
        )}
      </div>
    </section>
      <QuestsCard />
    </>
  );
}
