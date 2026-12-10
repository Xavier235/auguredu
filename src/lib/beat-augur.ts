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
  const dept = String(adapt?.departmentLabel || adapt?.department || "").trim();
  if (track === "jamb") return "JAMB / UTME";
  if (track === "waec") return "WAEC";
  if (track === "neco") return "NECO";
  if (level && dept) return `University · ${dept} · ${level} level`;
  return level ? `University · ${level} level` : "University";
}

/** Study-profiles department (catalogue id like "csc" or a display name) -> bank subjects. */
const DEPARTMENT_SUBJECTS: Record<string, string[]> = {
  csc: ["computer studies", "computer studies / ict", "computer", "ict"],
  mth: ["mathematics", "further mathematics"],
  phy: ["physics"],
  chm: ["chemistry"],
  bio: ["biology"],
  bch: ["biology", "chemistry"],
  mcb: ["biology", "chemistry"],
  eee: ["physics", "mathematics", "further mathematics"],
  mee: ["physics", "mathematics", "further mathematics"],
  cve: ["physics", "mathematics", "further mathematics"],
  che: ["chemistry", "physics", "mathematics"],
  acc: ["financial accounting", "principles of accounts", "commerce"],
  bus: ["commerce", "marketing", "economics", "financial accounting"],
  eco: ["economics", "commerce", "financial accounting"],
  mac: ["literature in english", "english language"],
  pol: ["government", "history", "civic education"],
  psy: ["biology", "government"],
  law: ["government", "civic education", "history"],
  mbbs: ["biology", "chemistry", "physics"],
  nsc: ["biology", "chemistry"],
  pht: ["biology", "physics"],
  pha: ["chemistry", "biology"],
  arc: ["geography", "mathematics"],
  eng: ["literature in english", "english language"],
  his: ["history", "government"],
  edu: ["english language", "literature in english"],
};

function deptKeys(adapt?: QuestAdaptContext): string[] {
  const raw = String(adapt?.department || adapt?.departmentLabel || "").trim().toLowerCase();
  if (!raw) return [];
  const found = Object.entries(DEPARTMENT_SUBJECTS)
    .filter(([id]) => raw.includes(id) || id.includes(raw.split(" ")[0]))
    .flatMap(([, subs]) => subs);
  if (found.length) return [...new Set(found)];
  // Free-text department names, e.g. "Computer Science".
  const words = raw.split(/\s+/).filter((w) => w.length > 3);
  return words;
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
  // Battles always need 10 questions — sets with fewer can never be submitted.
  const pool = QUIZ_SETS.filter((s) => s.questions.length >= BATTLE_QUESTIONS).toSorted((a, b) => a.id.localeCompare(b.id));
  if (hall !== "university") {
    const boardPool = pool.filter((s) => s.board === hall);
    if (boardPool.length >= 2) return boardPool;
  } else {
    // University hall: match the student's course (department) first,
    // then fall back to weak subjects, then the whole bank.
    const keys = deptKeys(adapt);
    if (keys.length) {
      const matches = pool.filter((s) => {
        const subject = s.subject.toLowerCase();
        return keys.some((k) => subject.includes(k) || k.includes(subject));
      });
      if (matches.length) return matches;
    }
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
  if (!pool.length) return null as any;
  const seed = fnv1a(`battle:${dateKey}:${round}`);
  const set = pool[seed % pool.length];
  // Difficulty preference: university 300/400 wants hard first, university
  // 100/200 wants foundation first; exam halls follow the AI target.
  const rankOf = (d?: string) => (d === "easy" ? 0 : d === "hard" ? 2 : 1);
  const level = levelNumber(adapt);
  const hardFirst =
    resolvedHall === "university"
      ? (level ?? 100) >= 300
      : difficultyNameFor(aiTarget) !== "Pilot";
  // Shuffle first for round-to-round variety, then stably prefer the
  // level's difficulty tier (stable sort keeps the shuffle within a tier).
  const shuffled = seeded([...set.questions], seed, "questions");
  const ranked = shuffled.toSorted((a, b) =>
    hardFirst ? rankOf(b.difficulty) - rankOf(a.difficulty) : rankOf(a.difficulty) - rankOf(b.difficulty)
  );
  const selected = ranked.slice(0, BATTLE_QUESTIONS);
  if (selected.length < BATTLE_QUESTIONS) return null as any;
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
