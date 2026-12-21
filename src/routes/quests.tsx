import { createFileRoute, Link, Outlet, useLocation, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/hooks/use-auth";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { QuestRewardClaim } from "@/components/quest-reward-claim";
import { claimLeaderboardBonus, getLeaderboardBonusStatus } from "@/lib/quests.functions";
import { dateKeyForLagos, lockedWalletText } from "@/lib/quests";
import { ArrowRight, Coins, Flame, Loader2, Lock, Medal, Swords, Trophy } from "lucide-react";

export const Route = createFileRoute("/quests")({
  validateSearch: (s: Record<string, unknown>) => ({
    claim: s.claim === "hard" ? ("hard" as const) : undefined,
  }),
  component: QuestsPage,
});

function LeaderboardBonusCard() {
  const { user } = useAuth();
  const statusFn = useServerFn(getLeaderboardBonusStatus);
  const claimFn = useServerFn(claimLeaderboardBonus);
  const [status, setStatus] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        const claim: any = await claimFn({});
        if (claim?.paid) setNotice(String(claim.reason ?? ""));
        const next: any = await statusFn({});
        setStatus(next);
      } catch (e: any) {
        setNotice(e?.message ?? "Leaderboard is loading.");
      } finally {
        setLoading(false);
      }
    })();
  }, [user?.id]);

  if (!user) return null;

  return (
    <section aria-label="Monthly top 5 bonus" className="mx-auto w-full max-w-7xl px-4 pt-6 sm:px-6">
      <div className="rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-widest text-primary">Monthly bonus</p>
            <h2 className="mt-1 text-2xl font-bold">Top 5 get 5,000 points monthly — stay in top 5 to keep it.</h2>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              Every month-end, the top 5 earners keep <strong>5,000 note points</strong> if they stay in the top 5.
              Points for notes — use them in the Notes Marketplace. {lockedWalletText()}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs font-semibold">
            <Trophy className="h-3.5 w-3.5 text-amber-500" /> This month: {status?.monthKey ?? "…"}
          </span>
        </div>

        {loading ? (
          <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading this month&apos;s leaderboard…</p>
        ) : (
          <>
            <div className="mt-4 grid gap-3 lg:grid-cols-[1fr_0.9fr]">
              <div className="rounded-2xl border border-border bg-background/60 p-4">
                <p className="text-sm font-bold">Top 5 this month</p>
                {status?.top5?.length > 0 ? (
                  <ol className="mt-3 space-y-2">
                    {status.top5.map((row: any) => (
                      <li key={row.userId ?? row.rank} className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-sm ${row.isYou ? "bg-primary/10 font-bold text-primary" : "bg-muted/70"}`}>
                        <span className="min-w-0 truncate">#{row.rank} {row.name}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">{row.completedQuests} quests · {row.points.toLocaleString()} pts</span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="mt-2 text-sm text-muted-foreground">No quest finishers yet this month. Finish a quest and be the first.</p>
                )}
              </div>
              <div className="rounded-2xl border border-border bg-background/60 p-4">
                <p className="text-sm font-bold">Your status</p>
                {status ? (
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {status.inTop5
                      ? `You are #${status.myRank} this month (${status.myPoints.toLocaleString()} pts from ${status.myQuests} quests). Stay there to keep 5,000 note points next month.`
                      : status.myRank
                        ? `You are #${status.myRank} this month (${status.myPoints.toLocaleString()} pts). You need ${Math.max(1, status.neededPoints || 0).toLocaleString()} more pts to reach #5.`
                        : `Finish a quest to join this month's race. Top 5 keep 5,000 note points every month.`}
                  </p>
                ) : (
                  <p className="mt-2 text-sm text-muted-foreground">Finish a quest to join this month&apos;s race.</p>
                )}
                {status?.lastPayout && (
                  <p className="mt-2 text-xs font-semibold text-emerald-600 dark:text-emerald-300">
                    Last bonus: {status.lastPayout.monthKey} — +{Number(status.lastPayout.points).toLocaleString()} note points. Paid once, never twice.
                  </p>
                )}
                {notice && <p className="mt-2 text-xs font-semibold text-emerald-600 dark:text-emerald-300">{notice}</p>}
                <p className="mt-2 text-xs text-muted-foreground">One payout per person per month. Retakes earn nothing. Suspicious or bot-speed runs are blocked and get nothing.</p>
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

function QuestsPage() {
  const navigate = useNavigate();
  const search = useSearch({ from: "/quests" });
  const dateKey = useMemo(() => dateKeyForLagos(new Date()), []);
  const [claimHighlight, setClaimHighlight] = useState(false);

  useEffect(() => {
    if (search.claim === "hard") {
      setClaimHighlight(true);
      const t = window.setTimeout(() => {
        document.getElementById("claim")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 350);
      return () => window.clearTimeout(t);
    }
  }, [search.claim]);

  const location = useLocation();
  if (location.pathname !== "/quests" && location.pathname !== "/quests/") return <Outlet />;

  return (
    <>
      <SiteHeader />
      <main>
        <section aria-label="Your quests today" className="mx-auto w-full max-w-7xl px-4 pt-6 sm:px-6">
          <div className="rounded-3xl border border-violet-500/25 bg-card p-5 shadow-sm sm:p-7">
            <p className="text-xs font-bold uppercase tracking-widest text-primary">Quests</p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight">Your quests today</h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              Easy quests earn note points. The very hard daily quest lets you choose <strong>5,000 note points or Premium for one month</strong> — one choice only.
              Points for notes — use them in the Notes Marketplace. Quests adapt to your class and get harder as you improve.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs font-semibold">
                <Flame className="h-3.5 w-3.5 text-orange-500" /> Daily quests · {dateKey}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs font-semibold">
                <Medal className="h-3.5 w-3.5 text-amber-500" /> Level up as you score
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs font-semibold">
                <Lock className="h-3.5 w-3.5 text-primary" /> Note points only, never cash
              </span>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link to="/quests/$kind" search={{ claim: undefined }} params={{ kind: "easy" }} className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-primary px-5 py-2 text-sm font-bold text-primary-foreground">
                Start easy quest <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/quests/$kind" search={{ claim: undefined }} params={{ kind: "hard" }} className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-violet-500/40 bg-violet-500/10 px-5 py-2 text-sm font-bold text-primary">
                <Swords className="h-4 w-4" /> Start very hard quest <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/beat-augur" className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-border bg-background px-4 py-2 text-sm font-semibold text-foreground">
                Beat Augur AI — You can&apos;t beat me
              </Link>
            </div>
          </div>
        </section>

        <section id="claim" className={claimHighlight ? "scroll-mt-20 rounded-3xl ring-2 ring-primary/60 ring-offset-2 ring-offset-background" : "scroll-mt-20"}>
          <QuestRewardClaim onClose={() => navigate({ to: "/" })} />
        </section>

        <LeaderboardBonusCard />

        <section aria-label="How quests adapt" className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6">
          <div className="rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-7">
            <p className="text-xs font-bold uppercase tracking-widest text-primary">Adaptive</p>
            <h2 className="mt-1 text-2xl font-bold">Quests get harder as you improve</h2>
            <div className="mt-3 grid gap-3 md:grid-cols-3">
              <div className="rounded-2xl border border-border bg-background/60 p-4">
                <p className="text-sm font-bold">University 100</p>
                <p className="mt-1 text-sm text-muted-foreground">Foundation questions, fewer questions (8 on the hard quest) — learn the base first.</p>
              </div>
              <div className="rounded-2xl border border-border bg-background/60 p-4">
                <p className="text-sm font-bold">University 200+</p>
                <p className="mt-1 text-sm text-muted-foreground">Harder, course-specific questions (10 on the hard quest), then very hard sets (12) when your scores are strong.</p>
              </div>
              <div className="rounded-2xl border border-border bg-background/60 p-4">
                <p className="text-sm font-bold">JAMB / WAEC / NECO</p>
                <p className="mt-1 text-sm text-muted-foreground">Exam-hard past-question style sets for your board — JAMB, WAEC or NECO only.</p>
              </div>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              <Coins className="mr-1 inline h-3.5 w-3.5" />
              All quest rewards are points for the Notes Marketplace only. They go to your points balance — never Naira, never withdrawable cash.
            </p>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
