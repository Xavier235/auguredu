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
  findSetById,
  planForSet,
  setMatchesAdapt,
  type QuestKind,
  type QuestPlan,
  type QuestQuestionView,
} from "@/lib/quests";
import { QUIZ_SETS } from "@/data/examBank";
import { UNIVERSITY_SETS } from "@/data/universityQuests";
import { difficultyHint } from "@/lib/academic-stage";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const dashboardSchema = z.object({ dateKey: z.string().regex(DATE_RE) });
const startSchema = z.object({ kind: z.enum(["easy", "hard"]), dateKey: z.string().regex(DATE_RE) });
const submitSchema = z.object({
  kind: z.enum(["easy", "hard"]),
  dateKey: z.string().regex(DATE_RE),
  // -1 = unanswered (dense arrays, never sparse holes -> never null on the wire).
  answers: z.array(z.number().int().min(-1).max(3)).min(1).max(20),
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
  return /does not exist|schema|quest_attempts|quest_completions|quest_progress|claim_easy|claim_hard|claim_leaderboard|quest_leaderboard|rpc/i.test(message);
}

/**
 * Per-student adaptation context (v57): the profile stage
 * (track/level from study_profiles, level from profiles) plus recent quest performance.
 * University 100 gets foundation questions; University 200+ gets harder,
 * course-specific questions; JAMB/WAEC/NECO gets exam-hard sets.
 * Weak subjects are prioritised; strong students get very-hard sets.
 * Everything is data-driven — no self-modifying code.
 */
export async function getAdaptContext(admin: any, userId: string) {
  let track = "university";
  let level: string | null = null;
  try {
    // profiles has no study_type/track columns (they live on study_profiles,
    // read just below) - selecting them here always 400s. Only level is on profiles.
    const { data: profile } = await admin
      .from("profiles")
      .select("level")
      .eq("id", userId)
      .maybeSingle();
    level = ((profile as any)?.level ?? null) as string | null;
  } catch {
    // Profile read failed — fall back to university defaults.
  }
  // study_profiles holds year + course (v59) — enrich university adaptation.
  let department: string | null = null;
  let departmentLabel: string | null = null;
  let courses: string | null = null;
  try {
    const { data: sp } = await admin
      .from("study_profiles")
      .select("track,level,department,courses")
      .eq("user_id", userId)
      .maybeSingle();
    const spRow = sp as any;
    if (spRow) {
      if (spRow.level) level = String(spRow.level);
      department = spRow.department ?? null;
      departmentLabel = spRow.department ?? null;
      courses = spRow.courses ?? null;
      const spTrack = String(spRow.track || "").toLowerCase();
      if (spTrack) track = spTrack;
    }
  } catch {
    // No study profile yet — defaults stay as-is.
  }
  let scores: number[] = [];
  let weakSubjects: string[] = [];
  try {
    const { data: recent } = await admin
      .from("quest_attempts")
      .select("score_pct,set_id")
      .eq("user_id", userId)
      .not("score_pct", "is", null)
      .order("created_at", { ascending: false })
      .limit(10);
    const rows = (recent ?? []) as any[];
    scores = rows.map((r) => Number(r.score_pct)).filter((n) => Number.isFinite(n));
    const subjectById = new Map([...QUIZ_SETS, ...UNIVERSITY_SETS].map((s) => [s.id, s.subject]));
    const weak = new Set<string>();
    for (const r of rows) {
      if (Number(r.score_pct) < 60 && r.set_id && subjectById.has(String(r.set_id))) {
        weak.add(String(subjectById.get(String(r.set_id))));
        if (weak.size >= 3) break;
      }
    }
    weakSubjects = [...weak];
  } catch {
    // No history yet — first quests are standard difficulty.
  }
  const avgScore = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
  return { track, level, difficultyHint: difficultyHint(scores), avgScore, weakSubjects, department, departmentLabel, courses };
}

/** Rank quest completions in a month window: most quests, then most points. */
async function rankMonth(admin: any, startISO: string, endISO: string) {
  const { data: completions } = await admin
    .from("quest_completions")
    .select("user_id,points_awarded,created_at")
    .gte("created_at", startISO)
    .lt("created_at", endISO)
    .limit(2000);
  const aggregate = new Map<string, { completedQuests: number; points: number }>();
  for (const row of (completions ?? []) as any[]) {
    const id = String(row.user_id);
    const current = aggregate.get(id) ?? { completedQuests: 0, points: 0 };
    current.completedQuests += 1;
    current.points += Math.max(0, Number(row.points_awarded) || 0);
    aggregate.set(id, current);
  }
  const ranked = [...aggregate.entries()]
    .sort((a, b) => b[1].completedQuests - a[1].completedQuests || b[1].points - a[1].points)
    .map(([id, stats], i) => ({ rank: i + 1, userId: id, completedQuests: stats.completedQuests, points: stats.points }));
  const ids = ranked.slice(0, 10).map((r) => r.userId);
  const names = new Map<string, string>();
  if (ids.length) {
    const { data: profiles } = await admin.from("profiles").select("id,display_name,username").in("id", ids);
    for (const p of (profiles ?? []) as any[]) names.set(String(p.id), String(p.display_name || p.username || "Student"));
  }
  return ranked.map((r) => ({ ...r, name: names.get(r.userId) ?? "Student" }));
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
      .select("id,quest_id,quest_date,quest_kind,set_id,status,score_pct,correct_count,points_awarded,reward_choice,started_at,submitted_at,blocked_reason")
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

    const adapt = await getAdaptContext(admin, context.userId);
    // Self-heal stale in_progress rows from a previous board (e.g. a NECO
    // set saved before the student registered as university). They must
    // never surface as "In progress" — drop them so the dashboard and the
    // questions page agree, and a fresh correct quest is created on open.
    const attemptsByKind: Record<string, any> = {};
    for (const row of (attempts ?? []) as any[]) {
      if (row.status === "in_progress" && !setMatchesAdapt(String((row as any).set_id ?? ""), adapt)) {
        try { await admin.from("quest_attempts").delete().eq("id", (row as any).id); } catch {}
        continue;
      }
      attemptsByKind[String(row.quest_kind)] = row;
    }
    const dashboardPlans = {
      easy: buildAttempt({ kind: "easy", dateKey, adapt }).plan,
      hard: buildAttempt({ kind: "hard", dateKey, adapt }).plan,
    };

    return {
      supported: true,
      dateKey,
      attempts: attemptsByKind,
      stageLabel: dashboardPlans.easy.stageLabel,
      adaptationNote: `Quests adapt to you: ${dashboardPlans.easy.adaptationNote} ${dashboardPlans.hard.adaptationNote}`,
      plans: dashboardPlans,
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
    const adapt = await getAdaptContext(admin, context.userId);
    const { plan, questions, correctIndexes } = buildAttempt({ kind, dateKey: data.dateKey, adapt });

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
      .select("id,questions,correct_answers,status,score_pct,quest_kind,quest_date,quest_id,set_id,question_count")
      .eq("user_id", context.userId)
      .eq("quest_id", plan.questId)
      .eq("quest_date", data.dateKey)
      .maybeSingle();

    if (existing && existing.status === "in_progress" && !setMatchesAdapt(String((existing as any).set_id ?? ""), adapt)) {
      // Leftover from a previous board — discard it and fall through to
      // create a fresh attempt from the student's current pool below.
      const { error: deleteError } = await admin.from("quest_attempts").delete().eq("id", existing.id);
      if (deleteError) {
        if (isMissingSchema(deleteError)) return { supported: false, reason: "Your points land the moment you finish — check your wallet after each quest." as const, plan };
        throw new Error(deleteError.message);
      }
      (existing as any) = null;
    }

    if (existing) {
      const publicQuestions = publicAttemptQuestions(existing);
      // Never re-roll: the plan must describe the stored attempt's set.
      const storedSet = findSetById(String((existing as any).set_id ?? ""), adapt);
      const storedPlan = storedSet
        ? planForSet(storedSet, kind, data.dateKey, publicQuestions.length || Number((existing as any).question_count ?? 0) || undefined, adapt)
        : plan;
      return {
        supported: true,
        attemptId: existing.id,
        plan: storedPlan,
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
    const adapt = await getAdaptContext(admin, context.userId);
    const { plan } = buildAttempt({ kind, dateKey: data.dateKey, adapt });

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
    if (!setMatchesAdapt(String((attempt as any).set_id ?? ""), adapt)) {
      // Wrong-board leftover (e.g. NECO questions for a university student).
      // Never score it — clear it and ask the student to start fresh.
      try { await admin.from("quest_attempts").delete().eq("id", attempt.id); } catch {}
      return { supported: true, blocked: true, scorePercent: null, reason: "This quest was saved for a different track — it has been cleared. Start again to get your current track's questions." as const, plan };
    }

    const correct = Array.isArray(attempt.correct_answers) ? attempt.correct_answers : [];
    const questionCount = Array.isArray(attempt.questions) ? attempt.questions.length : correct.length;
    if (data.answers.length !== questionCount) {
      return { supported: true, blocked: true, scorePercent: null, reason: `Answer all ${questionCount} questions before submitting.` as const, plan };
    }
    // Dense normalize: anything not a real choice is -1 (unanswered), never a hole/null.
    const normalizedAnswers: number[] = Array.from({ length: questionCount }, (_, i) => {
      const v = data.answers[i];
      return typeof v === "number" && v >= 0 && v <= 3 ? v : -1;
    });
    const answeredCount = normalizedAnswers.filter((v) => v >= 0).length;
    if (answeredCount < questionCount) {
      return { supported: true, blocked: true, scorePercent: null, reason: `Answer all ${questionCount} questions before submitting (${answeredCount}/${questionCount} answered).` as const, plan };
    }

    const now = new Date();
    const startedAt = new Date(attempt.started_at);
    const elapsedSeconds = Math.max(0, Math.round((now.getTime() - startedAt.getTime()) / 1000));
    const timing = isSuspiciousTiming({ elapsedSeconds, questionCount });
    const repeated = hasRepeatedPattern(normalizedAnswers);
    const { correct: correctCount, percent } = scoreAttempt(correct, normalizedAnswers);
    const threshold = kind === "hard" ? HARD_THRESHOLD_PERCENT : EASY_THRESHOLD_PERCENT;

    if (timing.suspicious || repeated) {
      const reason = timing.suspicious ? timing.reason : "answer sequence repeats exactly with no variation";
      const { error: blockError } = await admin
        .from("quest_attempts")
        .update({
          status: "quarantined",
          answers_submitted: normalizedAnswers,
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
          answers_submitted: normalizedAnswers,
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
          answers_submitted: normalizedAnswers,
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
        answers_submitted: normalizedAnswers,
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
      body: `You scored ${percent}%. Tap to claim your reward: 5,000 note points or Premium for one month. One choice only. Points for notes \u2014 use them in the Notes Marketplace.`,
      href: "/quests",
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
    const adapt = await getAdaptContext(admin, context.userId);
    const { plan } = buildAttempt({ kind: "hard", dateKey: data.dateKey, adapt });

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

/**
 * Weekly top-5 leaderboard monthly bonus (v57).
 * Rule: the top 5 earners keep 5,000 NOTE points per month ONLY if they
 * stay in the top 5 at the month-end snapshot. Points go to points_balance
 * (Notes Marketplace only, never withdrawable cash). One payout per user
 * per calendar month, enforced by the claim_leaderboard_bonus RPC
 * (unique user+month, service-role only, idempotent).
 */

export const getLeaderboardBonusStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const admin = adminClient();
    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
    const monthKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
    const ranked = await rankMonth(admin, monthStart.toISOString(), nextMonth.toISOString());
    const top5 = ranked.slice(0, 5).map((r) => ({ ...r, isYou: r.userId === context.userId }));
    const mine = ranked.find((r) => r.userId === context.userId) ?? null;
    const fifth = ranked[4] ?? null;
    const neededPoints = !mine || !fifth ? 0 : Math.max(0, fifth.points - mine.points);
    const { data: lastPayout } = await admin
      .from("quest_leaderboard_payouts")
      .select("month_key,points_awarded")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    return {
      monthKey,
      top5,
      myRank: mine?.rank ?? null,
      myPoints: mine?.points ?? 0,
      myQuests: mine?.completedQuests ?? 0,
      neededPoints,
      inTop5: Boolean(mine && mine.rank <= 5),
      lastPayout: lastPayout
        ? { monthKey: String((lastPayout as any).month_key), points: Number((lastPayout as any).points_awarded) }
        : null,
      bonusPoints: 5000,
    };
  });

export const claimLeaderboardBonus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const admin = adminClient();
    const now = new Date();
    const prevMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    const curMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const prevMonthKey = `${prevMonth.getUTCFullYear()}-${String(prevMonth.getUTCMonth() + 1).padStart(2, "0")}`;
    const ranked = await rankMonth(admin, prevMonth.toISOString(), curMonth.toISOString());
    const mine = ranked.find((r) => r.userId === context.userId) ?? null;
    if (!mine || mine.rank > 5) {
      return { paid: false, reason: "You were not in the top 5 last month, so there is no bonus to claim yet." as const };
    }
    const { data: claim, error } = await admin.rpc("claim_leaderboard_bonus", {
      p_user_id: context.userId,
      p_month_key: prevMonthKey,
      p_rank: mine.rank,
      p_points: 5000,
    });
    if (error) {
      if (isMissingSchema(error)) return { paid: false, reason: "Your points land the moment you finish \u2014 check your wallet after each quest." as const };
      throw new Error(error.message);
    }
    const row = Array.isArray(claim) ? claim[0] : claim;
    const idempotent = Boolean(row?.idempotent);
    if (!idempotent) {
      await admin.from("notifications").insert({
        user_id: context.userId,
        kind: "quest_reward",
        title: "You stayed in Top 5 \u2014 5,000 points added",
        body: "Points for notes \u2014 use them in the Notes Marketplace. They are note points only, never cash.",
        href: "/quests",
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
