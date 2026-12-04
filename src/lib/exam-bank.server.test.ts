import { describe, expect, it } from "vitest";
import { buildBankPaper } from "@/lib/exam-bank.server";

describe("exam question bank", () => {
  it("builds a complete 20-question JAMB Mathematics paper with valid answer keys", () => {
    const paper = buildBankPaper({
      board: "jamb",
      subject: "Mathematics",
      count: 20,
      difficulty: "standard",
      randomise: true,
    });

    expect(paper?.questions).toHaveLength(20);
    expect(paper?.questions.every((question) => question.options.length === 4 && question.answer >= 0 && question.answer < 4)).toBe(true);
  });

  it("falls back to generated questions when the requested paper exceeds the bank set", () => {
    expect(
      buildBankPaper({ board: "jamb", subject: "Mathematics", count: 21, difficulty: "standard", randomise: true }),
    ).toBeNull();
  });

  it("does not claim bank coverage for NECO or university courses that have no prepared set", () => {
    expect(
      buildBankPaper({ board: "neco", subject: "Biology", count: 20, difficulty: "standard", randomise: true }),
    ).toBeNull();
    expect(
      buildBankPaper({ board: "jamb", subject: "PHT 301 Neurological Physiotherapy I", count: 20, difficulty: "standard", randomise: true }),
    ).toBeNull();
  });

  it("does not repeat questions when a smaller randomized set is requested", () => {
    const paper = buildBankPaper({
      board: "waec",
      subject: "English Language",
      count: 10,
      difficulty: "standard",
      randomise: true,
    });

    expect(paper?.questions).toHaveLength(10);
    expect(new Set(paper?.questions.map((question) => question.q)).size).toBe(10);
  });
});