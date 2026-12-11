import { describe, expect, it } from "vitest";
import {
  boardForAdapt,
  buildAttempt,
  getQuestPlan,
  hasRepeatedPattern,
  normalizedLevel,
  scoreAttempt,
  setMatchesAdapt,
  shuffleArray,
} from "@/lib/quests";
import { QUIZ_SETS } from "@/data/examBank";
import { UNIVERSITY_SETS, universityPool } from "@/data/universityQuests";

const DATE = "2026-12-11";

describe("quest board filtering — university students only get university quests", () => {
  it("routes jamb/waec/neco tracks to their own board", () => {
    expect(boardForAdapt({ track: "jamb" })).toBe("jamb");
    expect(boardForAdapt({ track: "waec" })).toBe("waec");
    expect(boardForAdapt({ track: "neco" })).toBe("neco");
  });

  it("routes university tracks to university", () => {
    expect(boardForAdapt({ track: "university", level: "200" })).toBe("university");
    expect(boardForAdapt({})).toBe("university");
    expect(boardForAdapt({ department: "csc" })).toBe("university");
  });

  it("never mixes boards: waec plan uses only waec sets, university plan uses only university sets", () => {
    const waecPlan = getQuestPlan("easy", DATE, { track: "waec" });
    expect(waecPlan.board).toBe("waec");
    const waecSet = QUIZ_SETS.find((s) => s.id === waecPlan.setId);
    expect(waecSet?.board).toBe("waec");

    const uniPlan = getQuestPlan("easy", DATE, { track: "university", department: "csc", level: "100" });
    expect(uniPlan.board).toBe("university");
    expect(UNIVERSITY_SETS.some((s) => s.id === uniPlan.setId)).toBe(true);

    const necoPlan = getQuestPlan("hard", DATE, { track: "neco" });
    expect(necoPlan.board).toBe("neco");
  });

  it("university pool contains only university sets, including GST plus department", () => {
    const pool = universityPool("csc", "100");
    expect(pool.length).toBeGreaterThan(0);
    expect(pool.every((s) => s.board === "university")).toBe(true);
    expect(pool.some((s) => s.departments.includes("*"))).toBe(true);
    // csc department sets present
    expect(pool.some((s) => s.departments.includes("csc"))).toBe(true);
    // exam-board sets are never in the university pool
    expect(pool.some((s) => s.id.startsWith("uni-") === false)).toBe(false);
  });
});

describe("day stability — one quest never re-rolls the other", () => {
  it("same day + track gives the same easy and hard plans regardless of scores or weak subjects", () => {
    const base = { track: "waec", level: "SS3" };
    const easyA = getQuestPlan("easy", DATE, { ...base, avgScore: 40, weakSubjects: ["Physics"] });
    const easyB = getQuestPlan("easy", DATE, { ...base, avgScore: 95, weakSubjects: ["Chemistry"] });
    expect(easyB.setId).toBe(easyA.setId);
    expect(easyB.questionCount).toBe(easyA.questionCount);

    const hardA = getQuestPlan("hard", DATE, { ...base, avgScore: 40 });
    const hardB = getQuestPlan("hard", DATE, { ...base, avgScore: 95 });
    expect(hardB.setId).toBe(hardA.setId);

    // buildAttempt questions are also identical across adapt variations
    const a1 = buildAttempt({ kind: "easy", dateKey: DATE, adapt: { ...base, avgScore: 40, weakSubjects: ["Physics"] } });
    const a2 = buildAttempt({ kind: "easy", dateKey: DATE, adapt: { ...base, avgScore: 95, weakSubjects: ["Chemistry"] } });
    expect(a2.questions).toEqual(a1.questions);
    expect(a2.correctIndexes).toEqual(a1.correctIndexes);
  });

  it("university plans are stable across performance signals", () => {
    const adapt = { track: "university", department: "csc", level: "200" };
    const p1 = getQuestPlan("hard", DATE, { ...adapt, avgScore: 30 });
    const p2 = getQuestPlan("hard", DATE, { ...adapt, avgScore: 99, weakSubjects: ["Biology"] });
    expect(p2.setId).toBe(p1.setId);
    expect(p2.questionCount).toBe(p1.questionCount);
  });
});

describe("option shuffle — all 24 permutations reachable, none dominant", () => {
  it("reaches many permutations with uniform-ish spread", () => {
    const seen = new Map<string, number>();
    for (let seed = 1; seed <= 2400; seed++) {
      const shuffled = shuffleArray([0, 1, 2, 3], seed);
      const key = shuffled.join(",");
      seen.set(key, (seen.get(key) ?? 0) + 1);
    }
    expect(seen.size).toBe(24);
    const counts = [...seen.values()];
    const max = Math.max(...counts);
    const min = Math.min(...counts);
    // Each permutation should appear roughly 100 times; allow generous bounds.
    expect(max).toBeLessThan(200);
    expect(min).toBeGreaterThan(20);
  });

  it("shuffles produce different orders for different seeds", () => {
    const a = shuffleArray(["A", "B", "C", "D"], 11);
    const b = shuffleArray(["A", "B", "C", "D"], 99);
    expect(a).not.toEqual(b);
    expect([...a].sort()).toEqual(["A", "B", "C", "D"]);
  });
});

describe("dense answers and scoring", () => {
  it("scores -1 as wrong, never as correct, and perfect play scores 100%", () => {
    const { correctIndexes } = buildAttempt({ kind: "easy", dateKey: DATE, adapt: { track: "waec" } });
    const perfect = scoreAttempt(correctIndexes, [...correctIndexes]);
    expect(perfect.percent).toBe(100);
    const allUnanswered = scoreAttempt(correctIndexes, correctIndexes.map(() => -1));
    expect(allUnanswered.correct).toBe(0);
    expect(allUnanswered.percent).toBe(0);
  });

  it("repeated-pattern check ignores -1 and does not false-positive on perfect answers", () => {
    expect(hasRepeatedPattern([-1, -1, -1, -1, -1, -1, -1, -1])).toBe(false);
    expect(hasRepeatedPattern([0, 1, 2, 3, 0, 1, 2, 3])).toBe(false);
    expect(hasRepeatedPattern([1, 1, 1, 1, 1, 1, 1, 1])).toBe(true);
  });
});

describe("stale wrong-board attempts — university never continues NECO sets", () => {
  const uniAdapt = { track: "university", department: "csc", level: "400 level" };

  it("normalizes '400 level' to '400' so GST matching still works", () => {
    expect(normalizedLevel({ level: "400 level" })).toBe("400");
    expect(normalizedLevel({ level: "100" })).toBe("100");
    expect(normalizedLevel({})).toBeNull();
  });

  it("a 400-level CSC university plan is always a university set for easy and hard", () => {
    for (const kind of ["easy", "hard"] as const) {
      const plan = getQuestPlan(kind, DATE, uniAdapt);
      expect(plan.board).toBe("university");
      expect(UNIVERSITY_SETS.some((s) => s.id === plan.setId)).toBe(true);
    }
  });

  it("university pool for '400 level' + CSC is university-only with GST + department sets", () => {
    const pool = universityPool("Computer Science", "400 level");
    expect(pool.length).toBeGreaterThan(0);
    expect(pool.every((s) => s.board === "university")).toBe(true);
  });

  it("setMatchesAdapt never lets a university student continue a NECO/WAEC/JAMB set", () => {
    expect(setMatchesAdapt("financial-accounting-neco-guest", uniAdapt)).toBe(false);
    expect(setMatchesAdapt("financial-accounting-neco-guest", { track: "neco" })).toBe(true);
    expect(setMatchesAdapt("uni-csc", uniAdapt)).toBe(true);
    expect(setMatchesAdapt("uni-csc", { track: "neco" })).toBe(false);
    expect(setMatchesAdapt("no-such-set", uniAdapt)).toBe(false);
  });
});
