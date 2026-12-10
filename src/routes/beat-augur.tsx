import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/hooks/use-auth";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import {
  claimBeatLeaderboardBonus,
  getBeatAugurStatus,
  getBeatLeaderboardStatus,
  startBeatAugur,
  submitBeatAugur,
} from "@/lib/beat-augur.functions";
import { dateKeyForLagos, lockedWalletText } from "@/lib/quests";
import { HALL_LABELS, TAUNTS, type BattleHall } from "@/lib/beat-augur";
import { ArrowLeft, Bot, Check, Coins, Loader2, Lock, RotateCcw, Swords, Trophy } from "lucide-react";

export const Route = createFileRoute("/beat-augur")({
  component: BeatAugurPage,
});

const HALLS: BattleHall[] = ["university", "jamb", "waec", "neco"];

type BattleView = {
  attemptId: string;
  battleId: string;
  round: number;
  aiTarget: number;
  difficultyName: string;
  stageLabel: string;
  hall: BattleHall;
  hallLabel: string;
  subject: string;
  questions: Array<{ q: string; options: string[]; topic: string; difficulty: string }>;
};

function BeatBoardSection({ hall, refreshKey }: { hall: BattleHall; refreshKey: number }) {
  const { user } = useAuth();
  const statusFn = useServerFn(getBeatLeaderboardStatus);
  const claimFn = useServerFn(claimBeatLeaderboardBonus);
  const [status, setStatus] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    (async () => {
      try {
        const claim: any = await claimFn({ data: { hall } });
        if (claim?.paid) setNotice(String(claim.reason ?? ""));
        const next: any = await statusFn({ data: { hall } });
        setStatus(next);
      } catch (e: any) {
        setNotice(e?.message ?? "Leaderboard is loading.");
      } finally {
        setLoading(false);
      }
    })();
  }, [user?.id, hall, refreshKey]);

  if (!user) return null;

  return (
    <div className="rounded-2xl border border-border bg-background/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-bold">{HALL_LABELS[hall]} — monthly top 5</p>
        <span className="rounded-full bg-muted px-3 py-1 text-[11px] font-semibold text-muted-foreground">
          Top 5 get 5,000 points monthly — stay in top 5 to keep it
        </span>
      </div>
      {loading ? (
        <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading {HALL_LABELS[hall]}…</p>
      ) : status?.top5?.length > 0 ? (
        <ol className="mt-3 space-y-2">
          {status.top5.map((row: any) => (
            <li key={row.userId ?? row.rank} className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-sm ${row.isYou ? "bg-primary/10 font-bold text-primary" : "bg-muted/70"}`}>
              <span className="min-w-0 truncate">#{row.rank} {row.name}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{row.wins} wins · {row.points.toLocaleString()} pts</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">No battles settled in {HALL_LABELS[hall]} yet this month. Be the first to beat the AI.</p>
      )}
      {status && (
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
          {status.inTop5
            ? `You are #${status.myRank} here (${status.myPoints.toLocaleString()} pts from ${status.myWins} wins). Stay there to keep 5,000 note points next month.`
            : status.myRank
              ? `You are #${status.myRank} here. You need ${Math.max(1, status.neededPoints || 0).toLocaleString()} more pts to reach #5.`
              : "Win a battle here to join this hall's race."}
        </p>
      )}
      {status?.lastPayout && (
        <p className="mt-2 text-xs font-semibold text-emerald-600 dark:text-emerald-300">
          Last bonus here: {status.lastPayout.monthKey} — +{Number(status.lastPayout.points).toLocaleString()} note points. Paid once, never twice.
        </p>
      )}
      {notice && <p className="mt-2 text-xs font-semibold text-emerald-600 dark:text-emerald-300">{notice}</p>}
    </div>
  );
}

function BeatAugurPage() {
  const { user } = useAuth();
  const statusFn = useServerFn(getBeatAugurStatus);
  const startFn = useServerFn(startBeatAugur);
  const submitFn = useServerFn(submitBeatAugur);
  const dateKey = useMemo(() => dateKeyForLagos(new Date()), []);
  const [status, setStatus] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [hall, setHall] = useState<BattleHall>("university");
  const [battle, setBattle] = useState<BattleView | null>(null);
  const [answers, setAnswers] = useState<number[]>([]);
  const [working, setWorking] = useState(false);
  const [notice, setNotice] = useState("");
  const [result, setResult] = useState<any>(null);
  const [boardRefresh, setBoardRefresh] = useState(0);

  const [loadError, setLoadError] = useState("");
  const refresh = async (h: BattleHall) => {
    if (!user) return;
    setLoading(true);
    setLoadError("");
    try {
      const next: any = await statusFn({ data: { hall: h } });
      setStatus(next);
      if (next?.reason && next?.supported === false) setLoadError(String(next.reason));
      if (next?.suggestedHall && !battle) setHall(next.suggestedHall as BattleHall);
    } catch {
      setStatus({ supported: false, attemptsLeft: 0 });
      setLoadError("This hall could not load just now. Tap retry " + E + " your battles are safe.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh(hall);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, hall]);

  const pickHall = (h: BattleHall) => {
    setHall(h);
    setBattle(null);
    setResult(null);
    setAnswers([]);
    setNotice("");
  };

  const start = async () => {
    setWorking(true);
    setNotice("");
    setResult(null);
    try {
      const next: any = await startFn({ data: { dateKey, hall } });
      if (next.blocked || next.supported === false) {
        setNotice(String(next.reason ?? "Could not start a battle. Try again."));
        return;
      }
      setBattle(next);
      setAnswers([]);
    } catch (e: any) {
      setNotice(e?.message ?? "Could not start a battle. Try again.");
    } finally {
      setWorking(false);
    }
  };

  const submit = async () => {
    if (!battle) return;
    if (answers.length !== battle.questions.length) {
      setNotice(`Answer all ${battle.questions.length} questions first.`);
      return;
    }
    setWorking(true);
    setNotice("");
    try {
      const next: any = await submitFn({ data: { battleId: battle.battleId, answers } });
      setResult(next);
      if (next.blocked) setNotice(String(next.reason ?? "This battle was blocked."));
      void refresh(hall);
      setBoardRefresh((n) => n + 1);
    } catch (e: any) {
      setNotice(e?.message ?? "Could not check this battle. No reward was paid.");
    } finally {
      setWorking(false);
    }
  };

  if (!user) {
    return (
      <>
        <SiteHeader />
        <main className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6">
          <p className="text-sm text-muted-foreground">Sign in to play Beat Augur AI.</p>
          <Link to="/auth" className="mt-4 inline-flex min-h-[44px] items-center rounded-full bg-primary px-5 py-3 text-sm font-bold text-primary-foreground">Sign in</Link>
        </main>
        <SiteFooter />
      </>
    );
  }

  const answered = answers.length;
  const aiTarget = battle?.aiTarget ?? status?.aiTarget ?? 80;
  const attemptsLeft = status?.attemptsLeft ?? 0;
  const suggested = status?.suggestedHall as BattleHall | undefined;

  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
        <Link to="/quests" className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-semibold text-foreground">
          <ArrowLeft className="h-4 w-4" /> Back to quests
        </Link>

        <div className="mt-4 rounded-3xl border border-violet-500/30 bg-card p-5 shadow-sm sm:p-7">
          <p className="text-xs font-bold uppercase tracking-widest text-primary">Challenge mode</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">Beat Augur AI — You can&apos;t beat me</h1>

          {status?.stageLabel && (
            <p className="mt-3 rounded-2xl bg-primary/10 px-4 py-3 text-sm font-semibold text-primary">
              You&apos;re {status.stageLabel} — playing the {HALL_LABELS[hall]}.
              {suggested && suggested !== hall ? ` Switch to ${HALL_LABELS[suggested]}?` : " Your hall follows “Who are you studying as?”."}
            </p>
          )}

          <div className="mt-4 grid gap-2 sm:grid-cols-4" role="tablist" aria-label="Choose your hall">
            {HALLS.map((h) => (
              <button
                key={h}
                type="button"
                role="tab"
                aria-selected={hall === h}
                onClick={() => pickHall(h)}
                className={`min-h-[44px] rounded-2xl border px-3 py-3 text-sm font-bold ${hall === h ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background/60 hover:border-primary/40"}`}
              >
                {HALL_LABELS[h]}{h === suggested ? " ·" : ""}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Two halls: <strong>University hall</strong> (100–400 level, course-specific) and
            <strong> exam hall</strong> (JAMB · WAEC · NECO, exam tricks, timed). Rewards and boards are separate per hall.
          </p>

          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            10 questions. Beat my score to win. Win the first time today for <strong>200 note points</strong>,
            then <strong>50 points</strong> for the next wins (max 3 rewarded wins a day, per hall). Lose and get
            <strong> 10 consolation points</strong> once today. Points for notes — use them in the Notes Marketplace.
            {' '}{lockedWalletText()}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs font-semibold">
              <Bot className="h-3.5 w-3.5 text-violet-500" /> {HALL_LABELS[hall]} target: {aiTarget}%
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs font-semibold">
              <Swords className="h-3.5 w-3.5 text-primary" /> Battles left today: {loading ? "…" : attemptsLeft}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs font-semibold">
              <Trophy className="h-3.5 w-3.5 text-amber-500" /> Wins today: {status?.winsToday ?? 0}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs font-semibold">
              <Lock className="h-3.5 w-3.5 text-primary" /> Note points only, never cash
            </span>
          </div>

          <div className="mt-5 space-y-3">
            <div>
              <div className="flex justify-between text-xs font-semibold text-muted-foreground">
                <span>Augur AI — beat {aiTarget}%</span>
                <span>{battle?.difficultyName ?? (aiTarget >= 90 ? "Brutal" : aiTarget >= 75 ? "Challenging" : "Pilot")}</span>
              </div>
              <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-violet-500" style={{ width: `${aiTarget}%` }} />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-xs font-semibold text-muted-foreground">
                <span>You — {answered}/{battle?.questions.length ?? 10} answered</span>
                <span>{battle ? `${answered} of ${battle.questions.length}` : "Start to play"}</span>
              </div>
              <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${battle ? (answered / battle.questions.length) * 100 : 0}%` }} />
              </div>
            </div>
          </div>

          <p className="mt-4 rounded-2xl bg-muted px-4 py-3 text-sm font-semibold text-foreground">
            {result ? (result.beat ? TAUNTS.winning : TAUNTS.lost) : battle ? (answered === 0 ? TAUNTS.intro : "Keep going — finish all 10.") : TAUNTS.intro}
          </p>

          {loading ? (
            <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading today&apos;s battle…</p>
          ) : loadError || status?.supported === false ? (
            <div className="mt-4 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-200">
              <p>{loadError || "Your points land the moment you finish — check your wallet after each battle."}</p>
              <button type="button" onClick={() => void refresh(hall)} className="mt-2 inline-flex min-h-[44px] items-center gap-2 rounded-full border border-amber-600/40 bg-background px-4 py-2 text-sm font-bold">
                <RotateCcw className="h-4 w-4" /> Retry
              </button>
            </div>
          ) : !battle ? (
            <button
              type="button"
              disabled={working || attemptsLeft <= 0}
              onClick={() => void start()}
              className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-bold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-60"
            >
              {working ? <Loader2 className="h-4 w-4 animate-spin" /> : <Swords className="h-4 w-4" />}
              {attemptsLeft <= 0 ? "No battles left today in this hall — come back tomorrow" : `Start battle in ${HALL_LABELS[hall]} — beat the AI`}
            </button>
          ) : null}

          {notice && <p className="mt-3 rounded-2xl bg-muted px-4 py-3 text-sm font-semibold text-foreground">{notice}</p>}

          {battle && !result && (
            <div className="mt-5 space-y-4">
              <p className="text-sm font-bold">
                Round {battle.round} · {battle.hallLabel} · {battle.subject} · {battle.stageLabel} · AI wants {battle.aiTarget}%
              </p>
              {battle.stageLabel && <p className="text-xs font-semibold text-primary">{battle.stageLabel} · auto from your profile</p>}
              {battle.questions.length === 0 ? (
                <p className="rounded-2xl bg-muted px-4 py-3 text-sm font-semibold">No questions are ready for this round yet. Pick another hall or try again in a minute.</p>
              ) : battle.questions.map((question, qi) => (
                <fieldset key={qi} className="rounded-2xl border border-border p-4">
                  <legend className="px-1 text-xs font-bold uppercase tracking-widest text-muted-foreground">Question {qi + 1} · {question.topic}</legend>
                  <p className="font-semibold leading-relaxed">{question.q}</p>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {question.options.map((option, oi) => (
                      <button
                        key={oi}
                        type="button"
                        disabled={!!result}
                        onClick={() => setAnswers((prev) => { const next = [...prev]; next[qi] = oi; return next; })}
                        className={`min-h-[44px] rounded-2xl border px-4 py-3 text-left text-sm font-medium ${answers[qi] === oi ? "border-primary bg-primary/10" : "border-border hover:border-primary/40"}`}
                      >
                        <span className="mr-2 font-bold text-muted-foreground">{String.fromCharCode(65 + oi)}.</span>{option}
                      </button>
                    ))}
                  </div>
                </fieldset>
              ))}
              {battle.questions.length > 0 && (
              <button
                type="button"
                disabled={working || answers.length !== battle.questions.length}
                onClick={() => void submit()}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-bold text-primary-foreground disabled:opacity-60"
              >
                {working ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                Submit battle ({answers.length}/{battle.questions.length})
              </button>
              )}
            </div>
          )}

          {result && (
            <div className="mt-5 rounded-2xl border border-border bg-muted/70 p-4">
              <p className="text-lg font-bold">{result.blocked ? "This battle was blocked." : result.beat ? "You beat Augur AI!" : "The AI wins this round."}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {result.scorePercent != null ? `Your score: ${result.scorePercent}%` : ""}
                {result.aiTarget != null ? ` · AI target: ${result.aiTarget}%` : ""}
                {result.pointsAwarded ? ` · +${Number(result.pointsAwarded).toLocaleString()} note points` : ""}
                {result.nextAiTarget ? ` · Next AI target: ${result.nextAiTarget}%` : ""}
              </p>
              <p className="mt-1 text-xs font-semibold text-primary">Marked instantly on submit · Auto-marked</p>
              {result.reason && <p className="mt-2 text-sm font-semibold text-foreground">{result.reason}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => { setBattle(null); setResult(null); setAnswers([]); }} className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-border bg-background px-4 py-2.5 text-sm font-semibold">
                  <RotateCcw className="h-4 w-4" /> Rematch (fresh questions)
                </button>
                <Link to="/quests" className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground">
                  <Coins className="h-4 w-4" /> Back to quests
                </Link>
              </div>
            </div>
          )}
        </div>

        <section aria-label="Monthly hall boards" className="mt-6">
          <h2 className="text-xl font-bold">Monthly boards — one race per hall</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Top 5 in each hall keep 5,000 note points every month if they stay on top. Points for notes — never cash.
          </p>
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            <BeatBoardSection hall={hall} refreshKey={boardRefresh} />
            <BeatBoardSection hall={hall === "university" ? "jamb" : "university"} refreshKey={boardRefresh} />
            <BeatBoardSection hall={hall === "waec" || hall === "neco" ? "neco" : "waec"} refreshKey={boardRefresh} />
            <BeatBoardSection hall={hall === "neco" || hall === "waec" ? "waec" : "neco"} refreshKey={boardRefresh} />
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
