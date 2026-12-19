import { beforeEach, describe, expect, it } from "vitest";
import { loadLastExamPaper, saveLastExamPaper } from "./exam-cache";

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(k: string) { return this.map.get(k) ?? null; }
  setItem(k: string, v: string) { this.map.set(k, String(v)); }
  removeItem(k: string) { this.map.delete(k); }
  clear() { this.map.clear(); }
}

beforeEach(() => {
  (globalThis as any).localStorage = new MemoryStorage();
});

describe("exam paper cache", () => {
  it("round-trips the last generated paper", () => {
    const saved = saveLastExamPaper({
      title: "CSC 201 practice",
      source: "generated",
      subject: "CSC 201",
      questions: [{ q: "2+2?", options: ["3", "4"], answer: 1, explanation: "4", topic: "Maths" }],
    });
    expect(saved?.questions).toHaveLength(1);
    const loaded = loadLastExamPaper();
    expect(loaded?.title).toBe("CSC 201 practice");
    expect(loaded?.questions[0].answer).toBe(1);
  });

  it("refuses an empty paper and ignores corrupt storage", () => {
    expect(saveLastExamPaper({ title: "x", source: "bank", subject: "s", questions: [] })).toBeNull();
    (globalThis as any).localStorage.setItem("auguredu_last_exam_paper_v1", "{nope");
    expect(loadLastExamPaper()).toBeNull();
  });
});
