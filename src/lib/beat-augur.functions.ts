import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { z } from "zod";
import {
  BATTLE_CONSOLATION_POINTS,
  BATTLE_EXTRA_WIN_POINTS,
  BATTLE_FIRST_WIN_POINTS,
  BATTLE_MAX_ATTEMPTS_PER_DAY,
  BATTLE_MAX_REWARDED_WINS_PER_DAY,
  BATTLE_QUESTIONS,
  aiStageLabel,
  buildBattle,
  computeAiTarget,
  difficultyNameFor,
  hallForAdapt,
  hallLabelFor,
  scoreBattle,
  type BattleHall,
} from "@/lib/beat-augur";
import { getAdaptContext } from "@/lib/quests.functions";
import { dateKeyForLagos, hasRepeatedPattern, isSuspiciousTiming } from "@/lib/quests";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const HALL_RE = /^(university|jamb|waec|neco)$/;
const startSchema = z.object({
  dateKey: z.string().regex(DATE_RE),
  hall: z.string().regex(HALL_RE).default("university"),
});
const boardSchema = z.object({
  hall: z.string().regex(HALL_RE).default("university"),
});
const submitSchema = z.object({
  battleId: z.string().min(1).max(200),
  answers: z.array(z.number().int().min(0).max(3)).length(BATTLE_QUESTIONS),
});

function adminClient() {
  return supabaseAdmin as any;
}

function isMissingSchema(error: any): boolean {
  const message = String(error?.message ?? "").toLowerCase();
  return /does not exist|schema|beat_augur|beat_leaderboard|quest_attempts|quest_completions|rpc/i.test(message);
}

async function logBattleAlert(admin: any, userId: string, action: string, reason: string, details: string) {
  try {
    await admin.from("wallet_security_alerts").insert({
      blocked_user_id: userId,
      action,
      reason,
      details,
    });
  } catch {
    // Alerting failure must never turn a block into a reward.
  }
}

async function creditBattlePoints(admin: any, userId: string, points: number, reference: string) {
  await admin
    .from("user_wallets")
    .upsert(
      { user_id: userId, naira_balance: 0, pending_naira: 0, points_balance: 0 },
      { onConflict: "user_id", ignoreDuplicates: true }
    );
  const { data: wallet } = await admin.from("user_wallets").select("points_balance").eq("user_id", userId).maybeSingle();
  const next = Number(wallet?.points_balance ?? 0) + points;
  await admin.from("user_wallets").update({ points_balance: next, updated_at: new Date().toISOString() }).eq("user_id", userId);
  await admin.from("wallet_transactions").insert({
    user_id: userId,
    kind: "beat_augur",
    amount_naira: 0,
    amount_points: points,
    reference,
  });
}

async function getDailyRow(admin: any, userId: string, dateKey: string, hall: BattleHall) {
  const { data } = await admin
    .from("beat_augur_daily")
    .select("battles_played,rewarded_wins,consolation_awarded,best_score_pct")
    .eq("user_id", userId)
    .eq("battle_date", dateKey)
    .eq("hall", hall)
    .maybeSingle();
  return {
    battlesPlayed: Number(data?.battles_played ?? 0),
    rewardedWins: Number(data?.rewarded_wins ?? 0),
    consolationAwarded: Boolean(data?.consolation_awarded),
    bestScorePct: Number(data?.best_score_pct ?? 0),
  };
}

/** Rank one hall's battles in a month window: most wins, then most points. */
async function rankBeatMonth(admin: any, startISO: string, endISO: string, hall: BattleHall) {
  const { data: rows } = await admin
    .from("beat_augur_attempts")
    .select("user_id,points_awarded,beat_ai,created_at")
    .eq("hall", hall)
    .eq("status", "submitted")
    .gte("created_at", startISO)
    .lt("created_at", endISO)
    .limit(2000);
  const aggregate = new Map<string, { wins: number; points: number }>();
  for (const row of (rows ?? []) as any[]) {
    const id = String(row.user_id);
    const current = aggregate.get(id) ?? { wins: 0, points: 0 };
    if (row.beat_ai) current.wins += 1;
    current.points += Math.max(0, Number(row.points_awarded) || 0);
    aggregate.set(id, current);
  }
  const ranked = [...aggregate.entries()]
    .sort((a, b) => b[1].wins - a[1].wins || b[1].points - a[1].points)
    .map(([id, stats], i) => ({ rank: i + 1, userId: id, wins: stats.wins, points: stats.points }));
  const ids = ranked.slice(0, 10).map((r) => r.userId);
  const names = new Map<string, string>();
  if (ids.length) {
    const { data: profiles } = await admin.from("profiles").select("id,display_name,username").in("id", ids);
    for (const p of (profiles ?? []) as any[]) names.set(String(p.id), String(p.display_name || p.username || "Student"));
  }
  return ranked.map((r) => ({ ...r, name: names.get(r.userId) ?? "Student" }));
}

export const getBeatAugurStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => boardSchema.parse(d))
  .handler(async ({ data, context }) => {
    const admin = adminClient();
    const dateKey = dateKeyForLagos(new Date());
    const hall = data.hall as BattleHall;
    try {
      const adapt = await getAdaptContext(admin, context.userId);
      const suggestedHall = hallForAdapt(adapt);
      const daily = await getDailyRow(admin, context.userId, dateKey, hall).catch(() => null);
      const nextTarget = computeAiTarget(adapt, daily?.rewardedWins ?? 0);
      const stageLabel = aiStageLabel(adapt);
      if (!daily) {
        return { supported: false, dateKey, hall, suggestedHall, suggestedHallLabel: hallLabelFor(suggestedHall), stageLabel, attemptsLeft: BATTLE_MAX_ATTEMPTS_PER_DAY, winsToday: 0, aiTarget: nextTarget, reason: "The reward table is not ready yet " + E + " you can still play: your points land the moment you finish." as const };
      }
      return {
        supported: true,
        dateKey,
        hall,
        suggestedHall,
        suggestedHallLabel: hallLabelFor(suggestedHall),
        stageLabel,
        attemptsLeft: Math.max(0, BATTLE_MAX_ATTEMPTS_PER_DAY - daily.battlesPlayed),
        winsToday: daily.rewardedWins,
        bestScorePct: daily.bestScorePct,
        consolationUsed: daily.consolationAwarded,
        aiTarget: nextTarget,
      };
    } catch {
      // Never blank-screen: the hall shows retry instead of hanging.
      return { supported: false, dateKey, hall, suggestedHall: hall, suggestedHallLabel: hallLabelFor(hall), stageLabel: null, attemptsLeft: 0, winsToday: 0, aiTarget: 80, reason: "This hall could not load just now. Tap retry " + E + " your battles are safe." as const, retryable: true as const };
    }
  });

export const startBeatAugur = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => startSchema.parse(d))
  .handler(async ({ data, context }) => {
    const admin = adminClient();
    const today = dateKeyForLagos(new Date());
    if (data.dateKey !== today) throw new Error("That battle is no longer today's battle.");
    const hall = data.hall as BattleHall;
    const daily = await getDailyRow(admin, context.userId, data.dateKey, hall).catch(() => ({
      battlesPlayed: 0,
      rewardedWins: 0,
      consolationAwarded: false,
      bestScorePct: 0,
    }));
    if (daily.battlesPlayed >= BATTLE_MAX_ATTEMPTS_PER_DAY) {
      await logBattleAlert(admin, context.userId, "beat_augur_start", "daily_limit", `${hall}: ${daily.battlesPlayed} battles already played today.`);
      return { supported: true, blocked: true, reason: "You've used all 10 battles for today in this hall. Come back tomorrow — the AI waits." as const };
    }
    // Resume an unfinished battle instead of creating a duplicate row.
    const { data: open } = await admin
      .from("beat_augur_attempts")
      .select("id,set_id,questions,ai_target")
      .eq("user_id", context.userId)
      .eq("battle_date", data.dateKey)
      .eq("hall", hall)
      .eq("status", "in_progress")
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (open) {
      const adapt0 = await getAdaptContext(admin, context.userId);
      const savedQuestions = Array.isArray(open.questions) ? open.questions : [];
      return {
        supported: true,
        resumed: true,
        attemptId: open.id,
        battleId: "battle-" + data.dateKey + "-" + (daily.battlesPlayed + 1),
        round: daily.battlesPlayed + 1,
        aiTarget: Number(open.ai_target ?? 80),
        difficultyName: difficultyNameFor(Number(open.ai_target ?? 80)),
        stageLabel: aiStageLabel(adapt0),
        hall,
        hallLabel: hallLabelFor(hall),
        subject: String((open as any).set_id ?? "Your course"),
        questions: savedQuestions,
      };
    }
    const adapt = await getAdaptContext(admin, context.userId);
    const round = daily.battlesPlayed + 1;
    const aiTarget = computeAiTarget(adapt, daily.rewardedWins);
    const battle = buildBattle({ dateKey: data.dateKey, round, adapt, aiTarget, hall });
    if (!battle || !battle.questions?.length) {
      return { supported: false, reason: "No battle questions are ready for this hall yet. Try another hall, or come back soon." as const };
    }
    const { data: inserted, error } = await admin
      .from("beat_augur_attempts")
      .insert({
        user_id: context.userId,
        battle_date: data.dateKey,
        round_no: round,
        hall,
        set_id: battle.setId,
        questions: battle.questions,
        correct_answers: (battle as any).correctIndexes ?? [],
        ai_target: battle.aiTarget,
        status: "in_progress",
        points_awarded: 0,
        idempotency_key: `beat-augur:${context.userId}:${data.dateKey}:${hall}:${round}`,
      })
      .select("id,status")
      .single();
    if (error) {
      if (String((error as any).code) === "23505") {
        return { supported: false, reason: "You already have a battle open in this hall " + E + " finish it or refresh the page first." as const };
      }
      if (isMissingSchema(error)) return { supported: false, reason: "Your points land the moment you finish — check your wallet after each battle." as const };
      throw new Error(error.message);
    }
    return {
      supported: true,
      attemptId: inserted.id,
      battleId: battle.battleId,
      round,
      aiTarget: battle.aiTarget,
      difficultyName: battle.difficultyName,
      stageLabel: battle.stageLabel,
      hall: battle.hall,
      hallLabel: battle.hallLabel,
      subject: battle.subject,
      questions: battle.questions,
    };
  });

export const submitBeatAugur = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => submitSchema.parse(d))
  .handler(async ({ data, context }) => {
    const admin = adminClient();
    const today = dateKeyForLagos(new Date());
    const { data: attempts, error: readError } = await admin
      .from("beat_augur_attempts")
      .select("*")
      .eq("user_id", context.userId)
      .eq("status", "in_progress")
      .order("started_at", { ascending: false })
      .limit(5);
    if (readError) {
      if (isMissingSchema(readError)) return { supported: false, reason: "Your points land the moment you finish — check your wallet after each battle." as const };
      throw new Error(readError.message);
    }
    const attempt = (attempts ?? []).find((a: any) => String(a.battle_date) === today) ?? null;
    if (!attempt) {
      return { supported: true, blocked: true, reason: "Start a battle first. No reward without a saved battle." as const };
    }
    const hall = (attempt.hall as BattleHall) || "university";
    const correct = Array.isArray(attempt.correct_answers) ? attempt.correct_answers : [];
    const questionCount = Array.isArray(attempt.questions) ? attempt.questions.length : correct.length;
    if (data.answers.length !== questionCount) {
      return { supported: true, blocked: true, reason: `Answer all ${questionCount} questions before submitting.` as const };
    }
    const now = new Date();
    const startedAt = new Date(attempt.started_at);
    const elapsedSeconds = Math.max(0, Math.round((now.getTime() - startedAt.getTime()) / 1000));
    const timing = isSuspiciousTiming({ elapsedSeconds, questionCount });
    const repeated = hasRepeatedPattern(data.answers);
    const { correct: correctCount, percent } = scoreBattle(correct, data.answers);
    const aiTarget = Number(attempt.ai_target ?? 80);
    if (timing.suspicious || repeated) {
      const reason = timing.suspicious ? timing.reason : "answer sequence repeats exactly with no variation";
      await admin
        .from("beat_augur_attempts")
        .update({ status: "quarantined", score_pct: percent, blocked_reason: reason, updated_at: now.toISOString() })
        .eq("id", attempt.id)
        .eq("status", "in_progress");
      await logBattleAlert(admin, context.userId, "beat_augur_submit", timing.suspicious ? "bot_timing" : "pattern_spam", `${hall} battle ${attempt.id}; ${reason}; ${correctCount}/${questionCount} correct; ${elapsedSeconds}s.`);
      return { supported: true, blocked: true, scorePercent: percent, aiTarget, reason: `This battle was quarantined: ${reason}. No reward was paid.` as const };
    }
    const beat = percent >= aiTarget;
    const daily = await getDailyRow(admin, context.userId, today, hall).catch(() => ({ battlesPlayed: 0, rewardedWins: 0, consolationAwarded: false, bestScorePct: 0 }));
    let points = 0;
    let nextRewardedWins = daily.rewardedWins;
    let nextConsolation = daily.consolationAwarded;
    if (beat) {
      if (daily.rewardedWins === 0) points = BATTLE_FIRST_WIN_POINTS;
      else if (daily.rewardedWins < BATTLE_MAX_REWARDED_WINS_PER_DAY) points = BATTLE_EXTRA_WIN_POINTS;
      if (points > 0) nextRewardedWins = daily.rewardedWins + 1;
    } else if (!daily.consolationAwarded) {
      points = BATTLE_CONSOLATION_POINTS;
      nextConsolation = true;
    }
    if (points > 0) {
      await creditBattlePoints(admin, context.userId, points, `beat-augur:${attempt.id}`);
    }
    await admin
      .from("beat_augur_attempts")
      .update({
        status: "submitted",
        score_pct: percent,
        beat_ai: beat,
        points_awarded: points,
        submitted_at: now.toISOString(),
        updated_at: now.toISOString(),
      })
      .eq("id", attempt.id)
      .eq("status", "in_progress");
    await admin.from("beat_augur_daily").upsert(
      {
        user_id: context.userId,
        battle_date: today,
        hall,
        battles_played: daily.battlesPlayed + 1,
        rewarded_wins: nextRewardedWins,
        consolation_awarded: nextConsolation,
        best_score_pct: Math.max(daily.bestScorePct, percent),
        updated_at: now.toISOString(),
      },
      { onConflict: "user_id,battle_date,hall" }
    );
    return {
      supported: true,
      blocked: false,
      scorePercent: percent,
      aiTarget,
      beat,
      pointsAwarded: points,
      reason: beat
        ? points > 0
          ? `You beat Augur AI! +${points.toLocaleString()} note points. Points for notes — use them in the Notes Marketplace.`
          : "You beat Augur AI! Daily points cap reached — come back tomorrow for more."
        : points > 0
          ? `The AI wins this round, but +${points.toLocaleString()} consolation note points are yours.`
          : "The AI wins this round. Rematch?",
      nextAiTarget: computeAiTarget(await getAdaptContext(admin, context.userId), nextRewardedWins),
    };
  });

export const getBeatLeaderboardStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => boardSchema.parse(d))
  .handler(async ({ data, context }) => {
    const admin = adminClient();
    const hall = data.hall as BattleHall;
    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
    const monthKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
    const ranked = await rankBeatMonth(admin, monthStart.toISOString(), nextMonth.toISOString(), hall);
    const top5 = ranked.slice(0, 5).map((r) => ({ ...r, isYou: r.userId === context.userId }));
    const mine = ranked.find((r) => r.userId === context.userId) ?? null;
    const fifth = ranked[4] ?? null;
    const neededPoints = !mine || !fifth ? 0 : Math.max(0, fifth.points - mine.points);
    const { data: lastPayout } = await admin
      .from("beat_leaderboard_payouts")
      .select("month_key,points_awarded")
      .eq("user_id", context.userId)
      .eq("hall", hall)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    return {
      monthKey,
      hall,
      hallLabel: hallLabelFor(hall),
      top5,
      myRank: mine?.rank ?? null,
      myPoints: mine?.points ?? 0,
      myWins: mine?.wins ?? 0,
      neededPoints,
      inTop5: Boolean(mine && mine.rank <= 5),
      lastPayout: lastPayout
        ? { monthKey: String((lastPayout as any).month_key), points: Number((lastPayout as any).points_awarded) }
        : null,
      bonusPoints: 5000,
    };
  });

export const claimBeatLeaderboardBonus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => boardSchema.parse(d))
  .handler(async ({ data, context }) => {
    const admin = adminClient();
    const hall = data.hall as BattleHall;
    const now = new Date();
    const prevMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    const curMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const prevMonthKey = `${prevMonth.getUTCFullYear()}-${String(prevMonth.getUTCMonth() + 1).padStart(2, "0")}`;
    const ranked = await rankBeatMonth(admin, prevMonth.toISOString(), curMonth.toISOString(), hall);
    const mine = ranked.find((r) => r.userId === context.userId) ?? null;
    if (!mine || mine.rank > 5) {
      return { paid: false, reason: `You were not in the ${hallLabelFor(hall)} top 5 last month, so there is no bonus to claim yet.` as const };
    }
    const { data: claim, error } = await admin.rpc("claim_beat_leaderboard_bonus", {
      p_user_id: context.userId,
      p_month_key: prevMonthKey,
      p_hall: hall,
      p_rank: mine.rank,
      p_points: 5000,
    });
    if (error) {
      if (isMissingSchema(error)) return { paid: false, reason: "Your points land the moment you finish — check your wallet after each battle." as const };
      throw new Error(error.message);
    }
    const row = Array.isArray(claim) ? claim[0] : claim;
    const idempotent = Boolean(row?.idempotent);
    if (!idempotent) {
      await admin.from("notifications").insert({
        user_id: context.userId,
        kind: "quest_reward",
        title: `You stayed in ${hallLabelFor(hall)} Top 5 — 5,000 points added`,
        body: "Points for notes — use them in the Notes Marketplace. They are note points only, never cash.",
        href: "/beat-augur",
      });
    }
    return {
      paid: true,
      points: Number(row?.points_awarded ?? 5000),
      idempotent,
      monthKey: prevMonthKey,
      reason: idempotent
        ? "Already paid once for that month. No duplicate payout."
        : "5,000 note points added to your wallet." as const,
    };
  });
