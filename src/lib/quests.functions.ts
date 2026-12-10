import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { z } from "zod";
import {
  buildAttempt,
  dateKeyForLagos,
  EASY_THRESHOLD_PERCENT,
  HARD_THRESHOLD_PERCENT,
  hasRepeatedPattern,
  isSuspiciousTiming,
  scoreAttempt,
  type QuestKind,
  type QuestPlan,
  type QuestQuestionView,
} from "@/lib/quests";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const dashboardSchema = z.object({ dateKey: z.string().regex(DATE_RE) });
const startSchema = z.object({ kind: z.enum(["easy", "hard"]), dateKey: z.string().regex(DATE_RE) });
const submitSchema = z.object({
  kind: z.enum(["easy", "hard"]),
  dateKey: z.string().regex(DATE_RE),
  answers: z.array(z.number().int().min(0).max(3)).min(1).max(20),
});
const rewardSchema = z.object({
  dateKey: z.string().regex(DATE_RE),
  choice: z.enum(["points", "premium"]),
});

const OWNER_EMAIL = "ayindeadebola9@gmail.com";

function adminClient() {
  return supabaseAdmin as any;
}

function isMissingSchema(error: any): boolean {
  const message = String(error?.message ?? "").toLowerCase();
  return /does not exist|schema|quest_attempts|quest_completions|quest_progress|claim_easy|claim_hard|rpc/i.test(message);
}

async function logOwnerAlert({
  admin,
  userId,
  action,
  reason,
  details,
}: {
  admin: any;
  userId: string;
  action: string;
  reason: string;
  details: string;
}) {
  try {
    await admin.from("wallet_security_alerts").insert({
      blocked_user_id: userId,
      action,
      reason,
      details,
    });
  } catch {
    try {
      const ownerQuery = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      const owner = ownerQuery?.users?.find((u: any) => String(u.email).toLowerCase() === OWNER_EMAIL);
      if (owner) {
        await admin.from("notifications").insert({
          user_id: owner.id,
          kind: "security",
          title: `Quest security alert — ${action} blocked`,
          body: `Blocked ${action} for user ${userId}. Reason: ${reason}. ${details} No quest reward was paid.`,
          href: "/notes-market",
        });
      }
    } catch {
      // Alerting failure must never turn a block into a reward.
    }
  }
}

function publicAttemptQuestions(row: any): QuestQuestionView[] {
  const saved = Array.isArray(row?.questions) ? row.questions : [];
  return saved.map((q: any) => ({
    q: String(q.q),
    options: Array.isArray(q.options) ? q.options.map(String) : [],
    topic: String(q.topic ?? ""),
    difficulty: q.difficulty ?? "standard",
  }));
}

function nextActionForAttempt(row: any): string {
  if (!row) return "start";
  if (row.status === "quarantined") return "blocked";
  if (row.status === "rewarded") return "done";
  if (row.status === "reward_pending") return "choose_reward";
  if (row.status === "submitted") return row.score_pct >= (row.quest_kind === "hard" ? HARD_THRESHOLD_PERCENT : EASY_THRESHOLD_PERCENT) ? "claim_available" : "done";
  return "continue";
}

export const getMyQuestDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => dashboardSchema.parse(d))
  .handler(async ({ data, context }) => {
    const admin = adminClient();
    const today = dateKeyForLagos(new Date());
    const dateKey = data.dateKey === today ? data.dateKey : today;

    const { data: attempts, error: attemptsError } = await admin
      .from("quest_attempts")
      .select("id,quest_id,quest_date,quest_kind,status,score_pct,correct_count,points_awarded,reward_choice,started_at,submitted_at,blocked_reason")
      .eq("user_id", context.userId)
      .eq("quest_date", dateKey)
      .order("created_at", { ascending: true });
    if (attemptsError) {
      if (isMissingSchema(attemptsError)) return { supported: false, dateKey, attempts: [], streak: { currentDays: 0, bestDays: 0, bonusPoints: 250 }, leaderboard: [] };
      throw new Error(attemptsError.message);
    }

    const { data: progress } = await admin.from("quest_progress").select("current_streak,best_streak,total_points").eq("user_id", context.userId).maybeSingle();

    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const { data: completions } = await admin
      .from("quest_completions")
      .select("user_id,points_awarded,created_at")
      .gte("created_at", weekAgo)
      .order("created_at", { ascending: false })
      .limit(500);

    const aggregate = new Map<string, { completedQuests: number; points: number }>();
    for (const row of completions ?? []) {
      const id = String(row.user_id);
      const current = aggregate.get(id) ?? { completedQuests: 0, points: 0 };
      current.completedQuests += 1;
      current.points += Math.max(0, Number(row.points_awarded) || 0);
      aggregate.set(id, current);
    }
    const ranked = [...aggregate.entries()].sort((a, b) => b[1].completedQuests - a[1].completedQuests || b[1].points - a[1].points).slice(0, 5);
    const ids = ranked.map(([id]) => id);
    const names = new Map<string, string>();
    if (ids.length) {
      const { data: profiles } = await admin.from("profiles").select("id,display_name,username").in("id", ids);
      for (const p of profiles ?? []) names.set(String(p.id), String(p.display_name || p.username || "Student"));
    }
    const leaderboard = ranked.map(([id, stats], index) => ({
      rank: index + 1,
      userId: id,
      name: names.get(id) ?? "Student",
      completedQuests: stats.completedQuests,
      points: stats.points,
      isYou: id === context.userId,
    }));

    const attemptsByKind = Object.fromEntries((attempts ?? []).map((row: any) => [row.quest_kind, row]));

    return {
      supported: true,
      dateKey,
      attempts: attemptsByKind,
      streak: {
        currentDays: Number(progress?.current_streak ?? 0),
        bestDays: Number(progress?.best_streak ?? 0),
        bonusPoints: 250,
      },
      leaderboard,
    } as any;
  });

export const startQuestAttempt = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => startSchema.parse(d))
  .handler(async ({ data, context }) => {
    const admin = adminClient();
    const today = dateKeyForLagos(new Date());
    if (data.dateKey !== today) throw new Error("That quest is no longer today's quest.");
    const kind = data.kind as QuestKind;
    const { plan, questions, correctIndexes } = buildAttempt({ kind, dateKey: data.dateKey });

    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { count: recentStarts, error: startsError } = await admin
      .from("quest_attempts")
      .select("id", { count: "exact", head: true })
      .eq("user_id", context.userId)
      .gte("started_at", oneDayAgo);
    if (startsError) {
      if (isMissingSchema(startsError)) return { supported: false, reason: "Your points land the moment you finish — check your wallet after each quest." as const, plan };
      throw new Error(startsError.message);
    }
    if ((recentStarts ?? 0) >= 20) {
      await logOwnerAlert({
        admin,
        userId: context.userId,
        action: "quest_start",
        reason: "rapid_starts",
        details: `${recentStarts ?? 0} quest starts in the last 24 hours.`,
      });
      return { supported: true, blocked: true, reason: "Too many quest starts in a short time. This run was quarantined and no reward can be claimed." as const, plan };
    }

    const { data: existing } = await admin
      .from("quest_attempts")
      .select("id,questions,correct_answers,status,score_pct,quest_kind,quest_date,quest_id")
      .eq("user_id", context.userId)
      .eq("quest_id", plan.questId)
      .eq("quest_date", data.dateKey)
      .maybeSingle();

    if (existing) {
      const publicQuestions = publicAttemptQuestions(existing);
      return {
        supported: true,
        attemptId: existing.id,
        plan,
        questions: publicQuestions,
        existing: true,
        status: existing.status,
        nextAction: nextActionForAttempt(existing),
        scorePercent: existing.score_pct ?? null,
      };
    }

    const row = {
      user_id: context.userId,
      quest_id: plan.questId,
      quest_date: data.dateKey,
      quest_kind: kind,
      set_id: plan.setId,
      questions,
      correct_answers: correctIndexes,
      started_at: new Date().toISOString(),
      status: "in_progress",
      question_count: questions.length,
      points_awarded: 0,
      reward_choice: null,
      idempotency_key: `quest-attempt:${context.userId}:${plan.questId}:${data.dateKey}`,
      updated_at: new Date().toISOString(),
    };
    const { data: inserted, error } = await admin.from("quest_attempts").insert(row).select("id,status").single();
    if (error) {
      if (isMissingSchema(error)) return { supported: false, reason: "Your points land the moment you finish — check your wallet after each quest." as const, plan };
      if (String(error.code) === "23505") return { supported: true, blocked: true, reason: "This quest was already started. Retakes do not earn another reward." as const, plan };
      throw new Error(error.message);
    }
    return {
      supported: true,
      attemptId: inserted.id,
      plan,
      questions,
      existing: false,
      status: inserted.status,
      nextAction: "continue",
    };
  });

export const submitQuestAttempt = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => submitSchema.parse(d))
  .handler(async ({ data, context }) => {
    const admin = adminClient();
    const today = dateKeyForLagos(new Date());
    if (data.dateKey !== today) throw new Error("That quest is no longer today's quest.");
    const kind = data.kind as QuestKind;
    const { plan } = buildAttempt({ kind, dateKey: data.dateKey });

    const { data: attempt, error: readError } = await admin
      .from("quest_attempts")
      .select("*")
      .eq("user_id", context.userId)
      .eq("quest_id", plan.questId)
      .eq("quest_date", data.dateKey)
      .maybeSingle();
    if (readError) {
      if (isMissingSchema(readError)) return { supported: false, reason: "Your points land the moment you finish — check your wallet after each quest." as const, plan };
      throw new Error(readError.message);
    }
    if (!attempt) return { supported: true, blocked: true, reason: "Start this quest first. No reward can be claimed without a saved attempt." as const, plan };
    if (attempt.status === "quarantined") {
      await logOwnerAlert({
        admin,
        userId: context.userId,
        action: "quest_submit",
        reason: "quarantined_attempt",
        details: attempt.blocked_reason ?? "",
      });
      return { supported: true, blocked: true, scorePercent: null, reason: "This attempt was already quarantined. No reward is available." as const, plan };
    }
    if (attempt.status !== "in_progress") {
      return { supported: true, blocked: true, scorePercent: attempt.score_pct ?? null, reason: "This quest is already finished. Retakes never earn rewards." as const, plan };
    }

    const correct = Array.isArray(attempt.correct_answers) ? attempt.correct_answers : [];
    const questionCount = Array.isArray(attempt.questions) ? attempt.questions.length : correct.length;
    if (data.answers.length !== questionCount) {
      return { supported: true, blocked: true, scorePercent: null, reason: `Answer all ${questionCount} questions before submitting.` as const, plan };
    }

    const now = new Date();
    const startedAt = new Date(attempt.started_at);
    const elapsedSeconds = Math.max(0, Math.round((now.getTime() - startedAt.getTime()) / 1000));
    const timing = isSuspiciousTiming({ elapsedSeconds, questionCount });
    const repeated = hasRepeatedPattern(data.answers);
    const { correct: correctCount, percent } = scoreAttempt(correct, data.answers);
    const threshold = kind === "hard" ? HARD_THRESHOLD_PERCENT : EASY_THRESHOLD_PERCENT;

    if (timing.suspicious || repeated) {
      const reason = timing.suspicious ? timing.reason : "answer sequence repeats exactly with no variation";
      const { error: blockError } = await admin
        .from("quest_attempts")
        .update({
          status: "quarantined",
          answers_submitted: data.answers,
          submitted_at: now.toISOString(),
          updated_at: now.toISOString(),
          score_pct: percent,
          correct_count: correctCount,
          completion_time_seconds: elapsedSeconds,
          blocked_reason: reason,
          points_awarded: 0,
        })
        .eq("id", attempt.id)
        .eq("status", "in_progress");
      if (blockError && !isMissingSchema(blockError)) throw new Error(blockError.message);
      await logOwnerAlert({
        admin,
        userId: context.userId,
        action: "quest_submit",
        reason: timing.suspicious ? "bot_timing" : "pattern_spam",
        details: `${plan.questId}; reason: ${reason}; ${correctCount}/${questionCount} correct; ${elapsedSeconds}s.`,
      });
      return {
        supported: true,
        blocked: true,
        scorePercent: percent,
        reason: `This run was quarantined: ${reason}. No reward was paid.` as const,
        plan,
      };
    }

    const passed = percent >= threshold;
    if (!passed) {
      await admin
        .from("quest_attempts")
        .update({
          status: "submitted",
          answers_submitted: data.answers,
          submitted_at: now.toISOString(),
          updated_at: now.toISOString(),
          score_pct: percent,
          correct_count: correctCount,
          completion_time_seconds: elapsedSeconds,
          points_awarded: 0,
        })
        .eq("id", attempt.id)
        .eq("status", "in_progress");
      return { supported: true, blocked: false, passed: false, scorePercent: percent, reason: `Score ${percent}% — this quest needed ${threshold}%. No reward today.` as const, plan };
    }

    if (kind === "easy") {
      const { data: claim, error: claimError } = await admin.rpc("claim_easy_quest_reward", {
        p_user_id: context.userId,
        p_quest_id: plan.questId,
        p_quest_date: data.dateKey,
        p_score_pct: percent,
        p_points: 100,
      });
      if (claimError) {
        if (isMissingSchema(claimError)) return { supported: false, blocked: false, passed: true, scorePercent: percent, reason: "Your points land the moment you finish — check your wallet after each quest." as const, plan };
        await logOwnerAlert({ admin, userId: context.userId, action: "easy_claim", reason: "claim_error", details: `${plan.questId}; ${claimError.message}` });
        throw new Error(claimError.message);
      }
      const claimRow = Array.isArray(claim) ? claim[0] : claim;
      await admin
        .from("quest_attempts")
        .update({
          status: "rewarded",
          answers_submitted: data.answers,
          submitted_at: now.toISOString(),
          updated_at: now.toISOString(),
          score_pct: percent,
          correct_count: correctCount,
          completion_time_seconds: elapsedSeconds,
          points_awarded: Number(claimRow?.points_awarded ?? 0),
          reward_choice: "points",
        })
        .eq("id", attempt.id)
        .eq("status", "in_progress");
      return { supported: true, blocked: false, passed: true, scorePercent: percent, pointsAwarded: Number(claimRow?.points_awarded ?? 0), streakDays: Number(claimRow?.streak_days ?? 0), bonusAwarded: Boolean(claimRow?.bonus_awarded), reason: "Quest complete. Note points are in your wallet and can only buy notes." as const, plan };
    }

    await admin
      .from("quest_attempts")
      .update({
        status: "reward_pending",
        answers_submitted: data.answers,
        submitted_at: now.toISOString(),
        updated_at: now.toISOString(),
        score_pct: percent,
        correct_count: correctCount,
        completion_time_seconds: elapsedSeconds,
        points_awarded: 0,
      })
      .eq("id", attempt.id)
      .eq("status", "in_progress");

    const { error: rewardNotificationError } = await admin.from("notifications").insert({
      user_id: context.userId,
      kind: "quest_reward",
      title: "You won the very hard quest reward",
      body: `You scored ${percent}%. Tap to claim your reward: 5,000 note points or Premium for one month. One choice only.`,
      href: "/?claim=hard",
    });
    if (rewardNotificationError) {
      await logOwnerAlert({
        admin,
        userId: context.userId,
        action: "quest_notification",
        reason: "reward_notification_insert_error",
        details: `${plan.questId}; ${rewardNotificationError.message}`,
      });
    }
    return { supported: true, blocked: false, passed: true, scorePercent: percent, chooseReward: true, reason: "Very hard quest passed. Choose 5,000 note points or Premium for one month." as const, plan };
  });

export const chooseQuestReward = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => rewardSchema.parse(d))
  .handler(async ({ data, context }) => {
    const admin = adminClient();
    const today = dateKeyForLagos(new Date());
    if (data.dateKey !== today) throw new Error("That quest is no longer today's quest.");
    const { plan } = buildAttempt({ kind: "hard", dateKey: data.dateKey });

    const { data: attempt, error: readError } = await admin
      .from("quest_attempts")
      .select("*")
      .eq("user_id", context.userId)
      .eq("quest_id", plan.questId)
      .eq("quest_date", data.dateKey)
      .maybeSingle();
    if (readError) {
      if (isMissingSchema(readError)) return { supported: false, reason: "Your points land the moment you finish — check your wallet after each quest." as const, plan };
      throw new Error(readError.message);
    }
    if (!attempt || attempt.status === "quarantined") {
      return { supported: true, blocked: true, reason: "No completed very-hard quest is waiting for a reward." as const, plan };
    }
    if (attempt.status === "rewarded") {
      return { supported: true, blocked: false, awarded: true, idempotent: true, reason: "This reward was already claimed once. No duplicate reward was paid." as const, plan };
    }
    if (attempt.status !== "reward_pending") {
      return { supported: true, blocked: true, reason: "Finish the very hard quest first, without cheating or timing alerts." as const, plan };
    }

    const { data: claim, error: claimError } = await admin.rpc("claim_hard_quest_reward", {
      p_user_id: context.userId,
      p_quest_id: plan.questId,
      p_quest_date: data.dateKey,
      p_choice: data.choice,
      p_points: 5000,
      p_score_pct: Number(attempt.score_pct ?? 0),
    });
    if (claimError) {
      if (isMissingSchema(claimError)) return { supported: false, reason: "Your points land the moment you finish — check your wallet after each quest." as const, plan };
      await logOwnerAlert({ admin, userId: context.userId, action: "hard_claim", reason: "claim_error_or_monthly_cap", details: `${plan.questId}; ${claimError.message}` });
      return { supported: true, blocked: true, reason: "That reward was blocked. The top hard reward is limited to once per calendar month." as const, plan };
    }

    const claimRow = Array.isArray(claim) ? claim[0] : claim;
    await admin
      .from("quest_attempts")
      .update({
        status: "rewarded",
        updated_at: new Date().toISOString(),
        reward_choice: data.choice,
        points_awarded: Number(claimRow?.points_awarded ?? 0),
      })
      .eq("id", attempt.id)
      .eq("status", "reward_pending");
    return {
      supported: true,
      blocked: false,
      awarded: true,
      idempotent: Boolean(claimRow?.idempotent),
      pointsAwarded: Number(claimRow?.points_awarded ?? 0),
      premiumAwarded: Boolean(claimRow?.premium_awarded),
      streakDays: Number(claimRow?.streak_days ?? 0),
      bonusAwarded: Boolean(claimRow?.bonus_awarded),
      reason: data.choice === "points" ? "5,000 note points added to your wallet. They cannot be withdrawn as cash." : "Premium for one month is active on your account." as const,
      plan,
    };
  });
