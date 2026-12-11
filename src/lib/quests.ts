import { QUIZ_SETS, type GuestQuestion, type GuestSet } from "@/data/examBank";
import { UNIVERSITY_SETS, universityPool, type UniversitySet } from "@/data/universityQuests";

// Student quests v62 — fixed marking, stable daily plans, university-only quests.
// - Exam-board students (jamb/waec/neco) only ever get their own board's sets.
// - University students only ever get UNIVERSITY_SETS (GST + department).
// - A plan depends only on (kind, dateKey, track/board, department, level),
//   never on weak subjects or average score, so tapping/finishing one quest
//   can never re-roll the other quest on the same day.

export type QuestKind = "easy" | "hard";
export type QuestBoard = "jamb" | "waec" | "neco" | "university";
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
  board: QuestBoard;
  description: string;
  questionCount: number;
  thresholdPercent: number;
  reward: "points" | "choice";
  pointsReward: number;
  premiumReward: boolean;
  difficultyLabel: string;
  stageLabel: string;
  adaptationNote: string;
  message: string;
};

export type QuestAdaptContext = {
  track?: string | null;
  level?: string | null;
  difficultyHint?: "easy" | "standard" | "hard";
  avgScore?: number | null;
  weakSubjects?: string[];
  department?: string | null;
  departmentLabel?: string | null;
  courses?: string | null;
};

export type QuestSetSource = {
  id: string;
  subject: string;
  board: QuestBoard;
  description: string;
  questions: GuestQuestion[];
};

export const EASY_THRESHOLD_PERCENT = 70;
export const HARD_THRESHOLD_PERCENT = 90;
export const EASY_QUEST_POINTS = 100;
export const HARD_QUEST_POINTS = 5000;
export const STREAK_BONUS_POINTS = 250;
export const MIN_SECONDS_PER_QUESTION = 3;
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

export function boardForAdapt(adapt?: QuestAdaptContext): QuestBoard {
  const track = String(adapt?.track || "university").toLowerCase().trim();
  if (track === "jamb" || track === "waec" || track === "neco") return track;
  // A known department means the student is in university, even if track is blank.
  if (String(adapt?.department || adapt?.departmentLabel || "").trim()) return "university";
  return "university";
}

function fnv1a(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

/** Proper seeded RNG (mulberry32) — all 24 option permutations are reachable. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Seeded Fisher-Yates shuffle — uniform, no dominant permutations. */
export function shuffleArray<T>(items: T[], seed: number): T[] {
  const arr = [...items];
  const rnd = mulberry32(seed);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function stageLabelFor(adapt?: QuestAdaptContext): string {
  const track = String(adapt?.track || "university").toLowerCase();
  const level = String(adapt?.level || "").trim();
  const dept = String(adapt?.departmentLabel || adapt?.department || "").trim();
  if (track === "jamb") return "JAMB / UTME";
  if (track === "waec") return "WAEC";
  if (track === "neco") return "NECO";
  if (level && dept) return `University · ${dept} · ${level} level`;
  return level ? `University · ${level} level` : "University";
}

function levelNumber(adapt?: QuestAdaptContext): number | null {
  const n = parseInt(String(adapt?.level ?? "").replace(/[^0-9]/g, ""), 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Level as bare digits ("400 level" -> "400") for catalogue matching. */
export function normalizedLevel(adapt?: QuestAdaptContext): string | null {
  const n = levelNumber(adapt);
  return n != null ? String(n) : null;
}

function isFoundation(adapt?: QuestAdaptContext): boolean {
  const level = levelNumber(adapt);
  if (level != null) return level <= 100;
  return adapt?.difficultyHint === "easy";
}

/** Fixed counts — never depend on recent scores, so one quest cannot change the other. */
function questionCountFor(kind: QuestKind, _adapt?: QuestAdaptContext): number {
  return QUESTION_COUNT[kind];
}

function difficultyLabelFor(kind: QuestKind, adapt?: QuestAdaptContext): string {
  if (kind === "hard") return "Very hard";
  if (isFoundation(adapt)) return "Foundation";
  return "Standard";
}

function toSource(s: GuestSet | UniversitySet): QuestSetSource {
  return {
    id: s.id,
    subject: s.subject,
    board: (s as GuestSet).board ?? "university",
    description: s.description,
    questions: s.questions,
  };
}

/** The pool a student can ever draw from today. Exam boards and university never mix. */
export function poolFor(kind: QuestKind, adapt?: QuestAdaptContext): { board: QuestBoard; pool: QuestSetSource[] } {
  const board = boardForAdapt(adapt);
  if (board !== "university") {
    const valid = QUIZ_SETS.filter((s) => s.board === board && s.questions.length >= 8);
    const sorted = valid.slice().sort((a, b) => a.id.localeCompare(b.id));
    if (kind === "hard") {
      const veryHard = sorted.filter((s) => s.questions.some((q) => q.difficulty === "hard"));
      return { board, pool: (veryHard.length >= 4 ? veryHard : sorted).map(toSource) };
    }
    return { board, pool: sorted.map(toSource) };
  }
  // University: GST (level-matched) + department sets only.
  const dept = adapt?.department ?? adapt?.departmentLabel ?? null;
  const uniSets = universityPool(dept, normalizedLevel(adapt));
  // Prefer sets with hard questions for the hard quest, when enough exist.
  let pool = uniSets.map(toSource).slice().sort((a, b) => a.id.localeCompare(b.id));
  if (kind === "hard") {
    const veryHard = pool.filter((s) => s.questions.some((q) => q.difficulty === "hard"));
    if (veryHard.length >= 2) pool = veryHard;
  }
  return { board, pool };
}

export function findSetById(setId: string, adapt?: QuestAdaptContext): QuestSetSource | undefined {
  const id = String(setId || "").trim();
  if (!id) return undefined;
  const uni = UNIVERSITY_SETS.find((s) => s.id === id);
  if (uni) return toSource(uni);
  const exam = QUIZ_SETS.find((s) => s.id === id);
  if (exam) return toSource(exam);
  void adapt;
  return undefined;
}

/**
 * A stored attempt is only valid to continue when its set belongs to the
 * student's CURRENT board. Old rows can hold a set saved before the
 * student registered as university (or before v60's university-only fix):
 * e.g. a university student's in_progress row still holding a NECO set.
 * Those must never be shown — the server replaces them with a fresh set
 * from the student's real pool.
 */
export function setMatchesAdapt(setId: string, adapt?: QuestAdaptContext): boolean {
  const set = findSetById(String(setId || ""), adapt);
  if (!set) return false;
  return set.board === boardForAdapt(adapt);
}

function chooseSet(kind: QuestKind, dateKey: string, adapt?: QuestAdaptContext): QuestSetSource {
  const { board, pool } = poolFor(kind, adapt);
  // Fallback stays inside the same board — a university student must never
  // draw an exam-board set, and an exam-board student never a university set.
  const fallback =
    board === "university"
      ? UNIVERSITY_SETS.map(toSource).slice().sort((a, b) => a.id.localeCompare(b.id))
      : QUIZ_SETS.filter((s) => s.board === board && s.questions.length >= 8)
          .map(toSource)
          .slice()
          .sort((a, b) => a.id.localeCompare(b.id));
  const safePool = pool.length ? pool : fallback;
  const seed = fnv1a(`${kind}:${dateKey}:${board}:${String(adapt?.department ?? adapt?.departmentLabel ?? "")}:${normalizedLevel(adapt) ?? ""}`);
  return safePool[seed % safePool.length];
}

function pickQuestions(set: QuestSetSource, kind: QuestKind, dateKey: string, count: number): GuestQuestion[] {
  const seed = fnv1a(`${questIdFor(kind, dateKey)}:${set.id}`);
  const byTier = (tier: GuestQuestion["difficulty"]) => set.questions.filter((q) => q.difficulty === tier);
  const preferred =
    kind === "hard"
      ? [...byTier("hard"), ...byTier("standard"), ...byTier("easy")]
      : [...byTier("easy"), ...byTier("standard"), ...byTier("hard")];
  const chosen = shuffleArray(preferred, seed).slice(0, count);
  if (chosen.length >= count) return chosen;
  const rest = set.questions.filter((q) => !chosen.includes(q));
  return [...chosen, ...shuffleArray(rest, seed + 1).slice(0, count - chosen.length)];
}

function makePlan(set: QuestSetSource, kind: QuestKind, dateKey: string, count: number, adapt?: QuestAdaptContext): QuestPlan {
  const thresholdPercent = kind === "hard" ? HARD_THRESHOLD_PERCENT : EASY_THRESHOLD_PERCENT;
  return {
    questId: questIdFor(kind, dateKey),
    questDate: dateKey,
    kind,
    setId: set.id,
    subject: set.subject,
    board: set.board,
    description: set.description,
    questionCount: count,
    thresholdPercent,
    reward: kind === "hard" ? "choice" : "points",
    pointsReward: kind === "hard" ? HARD_QUEST_POINTS : EASY_QUEST_POINTS,
    premiumReward: kind === "hard",
    difficultyLabel: difficultyLabelFor(kind, adapt),
    stageLabel: stageLabelFor(adapt),
    adaptationNote: `Built for ${stageLabelFor(adapt)} — ${difficultyLabelFor(kind, adapt).toLowerCase()} questions · ${count} questions.`,
    message:
      kind === "hard"
        ? "Very hard daily quest. Score 90% or more to unlock your choice: 5,000 note points or Premium for one month. Note points are for notes only and cannot be withdrawn as cash."
        : "Easy daily quest. Score 70% or more to earn 100 note points. These points are for notes only and cannot be withdrawn as cash.",
  };
}

/** Rebuild the plan for an already-stored attempt (uses its saved set, never re-rolls). */
export function planForSet(
  set: QuestSetSource,
  kind: QuestKind,
  dateKey: string,
  count?: number,
  adapt?: QuestAdaptContext,
): QuestPlan {
  const qCount = count && count > 0 ? count : questionCountFor(kind, adapt);
  return makePlan(set, kind, dateKey, qCount, adapt);
}

/**
 * Build the daily question order and the option order from the same seed.
 * The server stores the shown option order and correct indexes, then scores
 * the answer indexes it receives — never a client-submitted percentage.
 */
export function buildAttempt({
  kind,
  dateKey,
  adapt,
}: {
  kind: QuestKind;
  dateKey: string;
  adapt?: QuestAdaptContext;
}): {
  plan: QuestPlan;
  questions: QuestQuestionView[];
  correctIndexes: number[];
} {
  const set = chooseSet(kind, dateKey, adapt);
  const count = questionCountFor(kind, adapt);
  const selected = pickQuestions(set, kind, dateKey, count);
  const seed = fnv1a(`${questIdFor(kind, dateKey)}:${set.id}:options`);
  const questions: QuestQuestionView[] = [];
  const correctIndexes: number[] = [];

  selected.forEach((question, qIndex) => {
    const indexedOptions = question.options.map((text, optionIndex) => ({ text, isCorrect: optionIndex === question.answer }));
    const shuffled = shuffleArray(indexedOptions, fnv1a(`${seed}:${qIndex}`));
    correctIndexes.push(shuffled.findIndex((o) => o.isCorrect));
    questions.push({
      q: question.q,
      options: shuffled.map((o) => o.text),
      topic: question.topic,
      difficulty: question.difficulty,
    });
  });

  const plan = makePlan(set, kind, dateKey, questions.length, adapt);
  return { plan, questions, correctIndexes };
}

export function getQuestPlan(kind: QuestKind, dateKey: string, adapt?: QuestAdaptContext): QuestPlan {
  return buildAttempt({ kind, dateKey, adapt }).plan;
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
  // -1 means unanswered and must never count as a repeated choice.
  const answered = answers.filter((v) => typeof v === "number" && v >= 0 && v <= 3);
  if (answered.length < 6) return false;
  const frequency = answered.reduce<Record<number, number>>((acc, value) => {
    acc[value] = (acc[value] ?? 0) + 1;
    return acc;
  }, {});
  const highest = Math.max(...Object.values(frequency));
  const repeatsCycle = [1, 2, 3].some((period) =>
    answered.every((value, index) => value === answered[index % period]),
  );
  return highest >= Math.ceil(answered.length * 0.8) || repeatsCycle;
}

/** Display helpers: points are a benefits wallet — they buy notes, never cash. */
export function lockedWalletText(): string {
  return "Note points only — not cash, never withdrawable.";
}

export function streakBonusNote(): string {
  return `Every seventh day in a streak adds ${STREAK_BONUS_POINTS.toLocaleString()} bonus note points.`;
}
