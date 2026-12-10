import { QUIZ_SETS, type GuestQuestion, type GuestSet } from "@/data/examBank";

// Student quests v54 — progression, not farmable payouts.
// Easy quests pay only in note points. Hard quests are daily, very hard,
// and offer a one-time monthly choice. Nothing here touches cash.

export type QuestKind = "easy" | "hard";
export type QuestQuestionView = {
  q: string;
  options: string[];
  topic: string;
  difficulty: "easy" | "standard" | "hard";
};
export type QuestPlan = {
  questId: string;
  questDate: string;
  kind: QuestKind;
  setId: string;
  subject: string;
  board: "jamb" | "waec" | "neco";
  description: string;
  questionCount: number;
  thresholdPercent: number;
  reward: "points" | "choice";
  pointsReward: number;
  premiumReward: boolean;
  message: string;
};

export const EASY_THRESHOLD_PERCENT = 70;
export const HARD_THRESHOLD_PERCENT = 90;
export const EASY_QUEST_POINTS = 100;
export const HARD_QUEST_POINTS = 5000;
export const STREAK_BONUS_POINTS = 250;
export const MIN_SECONDS_PER_QUESTION = 8;
export const MAX_SECONDS_PER_QUESTION = 300;

const QUESTION_COUNT: Record<QuestKind, number> = { easy: 8, hard: 10 };

/** Scores and quest dates use Africa/Lagos so the daily quest changes with the student day. */
export function dateKeyForLagos(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "01";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function questIdFor(kind: QuestKind, dateKey: string): string {
  return `${kind}-${dateKey}`;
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

/** Stable order for a seeded subset — daily questions are not picked from the client. */
function seeded<T>(items: T[], seed: number, salt: string): T[] {
  return [...items]
    .map((item, index) => ({ item, score: rank(seed, `${salt}:${index}`) }))
    .sort((a, b) => a.score - b.score)
    .map((x) => x.item);
}

function shuffle<T>(items: T[], seed: number, salt: string): T[] {
  return seeded(items, seed, salt);
}

function setPool(kind: QuestKind): GuestSet[] {
  const valid = QUIZ_SETS.filter((s) => s.questions.length >= 8);
  if (kind === "hard") {
    const veryHard = valid.filter((s) => s.questions.some((q) => q.difficulty === "hard"));
    return (veryHard.length >= 4 ? veryHard : valid).toSorted((a, b) => a.id.localeCompare(b.id));
  }
  return valid.toSorted((a, b) => a.id.localeCompare(b.id));
}

function chooseSet(kind: QuestKind, dateKey: string): GuestSet {
  const pool = setPool(kind);
  const seed = fnv1a(`${kind}:${dateKey}`);
  return pool[seed % pool.length];
}

function pickQuestions(set: GuestSet, kind: QuestKind, dateKey: string): GuestQuestion[] {
  const seed = fnv1a(`${questIdFor(kind, dateKey)}:${set.id}`);
  const preferred =
    kind === "hard"
      ? [...set.questions.filter((q) => q.difficulty === "hard"), ...set.questions.filter((q) => q.difficulty === "standard")]
      : [...set.questions.filter((q) => q.difficulty === "easy"), ...set.questions.filter((q) => q.difficulty === "standard")];
  const fallback = set.questions.filter((q) => !preferred.includes(q));
  const selected = seeded([...preferred, ...fallback], seed, "questions").slice(0, QUESTION_COUNT[kind]);
  return selected.length >= QUESTION_COUNT[kind] ? selected : seeded(set.questions, seed, "all").slice(0, QUESTION_COUNT[kind]);
}

/**
 * Build the daily question order and the option order from the same seed.
 * The server stores the shown option order and correct indexes, then scores
 * the answer indexes it receives — never a client-submitted percentage.
 */
export function buildAttempt({
  kind,
  dateKey,
}: {
  kind: QuestKind;
  dateKey: string;
}): {
  plan: QuestPlan;
  questions: QuestQuestionView[];
  correctIndexes: number[];
} {
  const set = chooseSet(kind, dateKey);
  const selected = pickQuestions(set, kind, dateKey);
  const seed = fnv1a(`${questIdFor(kind, dateKey)}:${set.id}:options`);
  const questions: QuestQuestionView[] = [];
  const correctIndexes: number[] = [];

  selected.forEach((question, qIndex) => {
    const indexedOptions = question.options.map((text, optionIndex) => ({ text, isCorrect: optionIndex === question.answer }));
    const shuffled = shuffle(indexedOptions, fnv1a(`${seed}:${qIndex}`), "options");
    correctIndexes.push(shuffled.findIndex((o) => o.isCorrect));
    questions.push({
      q: question.q,
      options: shuffled.map((o) => o.text),
      topic: question.topic,
      difficulty: question.difficulty,
    });
  });

  const thresholdPercent = kind === "hard" ? HARD_THRESHOLD_PERCENT : EASY_THRESHOLD_PERCENT;
  const plan: QuestPlan = {
    questId: questIdFor(kind, dateKey),
    questDate: dateKey,
    kind,
    setId: set.id,
    subject: set.subject,
    board: set.board,
    description: set.description,
    questionCount: questions.length,
    thresholdPercent,
    reward: kind === "hard" ? "choice" : "points",
    pointsReward: kind === "hard" ? HARD_QUEST_POINTS : EASY_QUEST_POINTS,
    premiumReward: kind === "hard",
    message:
      kind === "hard"
        ? "Very hard daily quest. Score 90% or more to unlock your choice: 5,000 note points or Premium for one month. Note points are for notes only and cannot be withdrawn as cash."
        : "Easy daily quest. Score 70% or more to earn 100 note points. These points are for notes only and cannot be withdrawn as cash.",
  };
  return { plan, questions, correctIndexes };
}

export function getQuestPlan(kind: QuestKind, dateKey: string): QuestPlan {
  return buildAttempt({ kind, dateKey }).plan;
}

export function scoreAttempt(correctIndexes: number[], answers: number[]): { correct: number; percent: number } {
  const total = correctIndexes.length;
  const correct = correctIndexes.reduce((sum, correctIndex, i) => sum + (answers[i] === correctIndex ? 1 : 0), 0);
  return { correct, percent: total ? Math.round((correct / total) * 100) : 0 };
}

export function minimumElapsedSeconds(questionCount: number): number {
  return Math.max(1, questionCount * MIN_SECONDS_PER_QUESTION);
}

export function isSuspiciousTiming({
  elapsedSeconds,
  questionCount,
}: {
  elapsedSeconds: number;
  questionCount: number;
}):
  | { suspicious: true; reason: string }
  | { suspicious: false } {
  if (!Number.isFinite(elapsedSeconds) || elapsedSeconds < 0) return { suspicious: true, reason: "invalid completion time" };
  const minimum = minimumElapsedSeconds(questionCount);
  if (elapsedSeconds < minimum) return { suspicious: true, reason: `completed in ${elapsedSeconds}s; the server minimum for ${questionCount} questions is ${minimum}s` };
  const maximum = Math.max(minimum, questionCount * MAX_SECONDS_PER_QUESTION);
  if (elapsedSeconds > maximum) return { suspicious: true, reason: `completion took ${elapsedSeconds}s, longer than the ${maximum}s allowed window` };
  return { suspicious: false };
}

export function hasRepeatedPattern(answers: number[]): boolean {
  if (answers.length < 6) return false;
  const frequency = answers.reduce<Record<number, number>>((acc, value) => {
    acc[value] = (acc[value] ?? 0) + 1;
    return acc;
  }, {});
  const highest = Math.max(...Object.values(frequency));
  const repeatsCycle = [1, 2, 3].some((period) =>
    answers.every((value, index) => value === answers[index % period])
  );
  return highest >= Math.ceil(answers.length * 0.8) || repeatsCycle;
}

/** Display helpers: points are a benefits wallet — they buy notes, never cash. */
export function lockedWalletText(): string {
  return "Note points only — not cash, never withdrawable.";
}

export function streakBonusNote(): string {
  return `Every seventh day in a streak adds ${STREAK_BONUS_POINTS.toLocaleString()} bonus note points.`;
}
