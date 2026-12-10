import { QUIZ_SETS, type GuestSet } from "@/data/examBank";
import type { QuestAdaptContext, QuestQuestionView } from "@/lib/quests";

// Beat Augur AI (v57) — "You can't beat me".
// A timed quiz battle: the student answers 10 questions and must beat the
// AI's adaptive score target. Wins pay note-only points for the Notes
// Marketplace (never cash): 200 for the first win of the day, then 50
// for the next wins (max 3 rewarded wins/day). A loss pays 10 consolation
// points once per day. Retakes are fresh random questions but earn
// nothing extra after the caps.

export const BATTLE_QUESTIONS = 10;
export const BATTLE_FIRST_WIN_POINTS = 200;
export const BATTLE_EXTRA_WIN_POINTS = 50;
export const BATTLE_CONSOLATION_POINTS = 10;
export const BATTLE_MAX_REWARDED_WINS_PER_DAY = 3;
export const BATTLE_MAX_ATTEMPTS_PER_DAY = 10;

export type BattleQuestionView = QuestQuestionView;

/**
 * Two halls, auto-selected by academic stage (v57):
 *  - University hall: course/level-specific questions, university pacing.
 *    The AI benchmark rises with level (100 -> 200 -> 300/400).
 *  - Exam hall: JAMB | WAEC | NECO sub-choices, each with its own
 *    exam-style bank (the 59 sets / 990 questions), exam tricks, timed.
 * The student picks their hall via "Who are you studying as?"; the AI
 * suggests the matching hall on the /beat-augur landing.
 */
export type BattleHall = "university" | "jamb" | "waec" | "neco";

export const HALL_LABELS: Record<BattleHall, string> = {
  university: "University hall",
  jamb: "JAMB hall",
  waec: "WAEC hall",
  neco: "NECO hall",
};

export function hallForAdapt(adapt?: QuestAdaptContext): BattleHall {
  const track = String(adapt?.track || "university").toLowerCase();
  if (track === "jamb") return "jamb";
  if (track === "waec") return "waec";
  if (track === "neco") return "neco";
  return "university";
}

export function hallLabelFor(hall: BattleHall): string {
  return HALL_LABELS[hall];
}

export function aiStageLabel(adapt?: QuestAdaptContext): string {
  const track = String(adapt?.track || "university").toLowerCase();
  const level = String(adapt?.level || "").trim();
  if (track === "jamb") return "JAMB / UTME";
  if (track === "waec") return "WAEC";
  if (track === "neco") return "NECO";
  return level ? `University · ${level} level` : "University";
}

function levelNumber(adapt?: QuestAdaptContext): number | null {
  const n = parseInt(String(adapt?.level ?? "").replace(/[^0-9]/g, ""), 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * The AI's score target adapts to the student:
 *  - University 100 -> low bar (60) so fundamentals are beatable.
 *  - University 200/300/400 -> higher bar (75-85).
 *  - JAMB / WAEC / NECO -> exam-hard bar (80).
 *  - Recent average score pushes it up (avg + 5), capped 55-95.
 *  - Each rewarded win today ramps the AI up by 2 points (max +10).
 */
export function computeAiTarget(adapt?: QuestAdaptContext, winsToday = 0): number {
  const track = String(adapt?.track || "university").toLowerCase();
  const level = levelNumber(adapt);
  let base: number;
  if (["jamb", "waec", "neco"].includes(track)) base = 80;
  else if (level != null && level <= 100) base = 60;
  else if (level != null && level >= 300) base = 85;
  else if (level != null && level >= 200) base = 75;
  else base = 70;
  let target = base;
  if (adapt?.avgScore != null) target = Math.min(95, Math.max(55, adapt.avgScore + 5));
  target += Math.min(10, Math.max(0, winsToday) * 2);
  return Math.min(95, Math.max(55, Math.round(target)));
}

export function difficultyNameFor(target: number): string {
  if (target >= 90) return "Brutal";
  if (target >= 75) return "Challenging";
  return "Pilot";
}

function fnv1a(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

function rank(seed: number, salt: string): number {
  return fnv1a(`${seed}:${salt}`);
}

/** Stable order for a seeded subset — questions are not picked from the client. */
function seeded<T>(items: T[], seed: number, salt: string): T[] {
  return [...items]
    .map((item, index) => ({ item, score: rank(seed, `${salt}:${index}`) }))
    .sort((a, b) => a.score - b.score)
    .map((x) => x.item);
}

function battlePool(hall: BattleHall, adapt?: QuestAdaptContext): GuestSet[] {
  const pool = QUIZ_SETS.filter((s) => s.questions.length >= 8).toSorted((a, b) => a.id.localeCompare(b.id));
  if (hall !== "university") {
    const boardPool = pool.filter((s) => s.board === hall);
    if (boardPool.length >= 2) return boardPool;
  }
  const weak = (adapt?.weakSubjects ?? []).map((s) => s.toLowerCase().trim()).filter(Boolean);
  if (weak.length) {
    const matches = pool.filter((s) =>
      weak.some((w) => s.subject.toLowerCase().includes(w) || w.includes(s.subject.toLowerCase()))
    );
    if (matches.length) return matches;
  }
  return pool;
}

/**
 * Build one battle: 10 fresh random questions from the seeded daily set,
 * with shuffled options. The server stores the shown option order and
 * correct indexes, then scores the answer indexes it receives — never a
 * client-submitted percentage.
 */
export function buildBattle({
  dateKey,
  round,
  adapt,
  aiTarget,
  hall,
}: {
  dateKey: string;
  round: number;
  adapt?: QuestAdaptContext;
  aiTarget: number;
  hall?: BattleHall;
}): {
  battleId: string;
  setId: string;
  subject: string;
  questions: BattleQuestionView[];
  correctIndexes: number[];
  aiTarget: number;
  difficultyName: string;
  stageLabel: string;
  hall: BattleHall;
  hallLabel: string;
} {
  const resolvedHall = hall ?? hallForAdapt(adapt);
  const pool = battlePool(resolvedHall, adapt);
  const seed = fnv1a(`battle:${dateKey}:${round}`);
  const set = pool[seed % pool.length];
  const hardPick = difficultyNameFor(aiTarget) !== "Pilot";
  const preferred = hardPick
    ? [...set.questions.filter((q) => q.difficulty === "hard"), ...set.questions.filter((q) => q.difficulty === "standard")]
    : [...set.questions.filter((q) => q.difficulty === "standard"), ...set.questions.filter((q) => q.difficulty === "easy")];
  const fallback = set.questions.filter((q) => !preferred.includes(q));
  const selected = seeded([...preferred, ...fallback], seed, "questions").slice(0, BATTLE_QUESTIONS);
  const optionSeed = fnv1a(`battle-options:${dateKey}:${round}:${set.id}`);
  const questions: BattleQuestionView[] = [];
  const correctIndexes: number[] = [];
  selected.forEach((question, qIndex) => {
    const indexedOptions = question.options.map((text, optionIndex) => ({
      text,
      isCorrect: optionIndex === question.answer,
    }));
    const shuffled = seeded(indexedOptions, fnv1a(`${optionSeed}:${qIndex}`), "options");
    correctIndexes.push(shuffled.findIndex((o) => o.isCorrect));
    questions.push({
      q: question.q,
      options: shuffled.map((o) => o.text),
      topic: question.topic,
      difficulty: question.difficulty,
    });
  });
  return {
    battleId: `battle-${dateKey}-${round}`,
    setId: set.id,
    subject: set.subject,
    questions,
    correctIndexes,
    aiTarget,
    difficultyName: difficultyNameFor(aiTarget),
    stageLabel: aiStageLabel(adapt),
    hall: resolvedHall,
    hallLabel: hallLabelFor(resolvedHall),
  };
}

export function scoreBattle(
  correctIndexes: number[],
  answers: number[]
): { correct: number; percent: number } {
  const total = correctIndexes.length;
  const correct = correctIndexes.reduce(
    (sum, correctIndex, i) => sum + (answers[i] === correctIndex ? 1 : 0),
    0
  );
  return { correct, percent: total ? Math.round((correct / total) * 100) : 0 };
}

/** Playful, student-friendly AI taunts. */
export const TAUNTS = {
  intro: "You can't beat me. 10 questions. Beat my score — if you can.",
  losing: "Ouch, you're catching up…",
  winning: "You beat me! Legend.",
  lost: "I told you. Rematch?",
} as const;
