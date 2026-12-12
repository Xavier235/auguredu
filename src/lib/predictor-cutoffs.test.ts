import { describe, expect, it } from "vitest";
import { UNIVERSITIES, getUniversity, predict, type PredictorInput } from "@/lib/predictor";
import { toBaseCourse, type SourcedCourse } from "@/lib/dynamic-catalog";

const inputFor = (universityId: string, jambScore: number): PredictorInput => ({
  universityId,
  jambScore,
  postUtmeScore: 65,
  oLevelGrades: ["B3", "B3", "C4", "C4", "C5"],
  subjectCombo: "science",
  isIndigene: false,
  interests: ["tech", "science"],
});

describe("predictor cutoff honesty — sourced, existing, or not published", () => {
  it("has exactly 355 unique universities", () => {
    expect(UNIVERSITIES).toHaveLength(355);
    expect(new Set(UNIVERSITIES.map((u) => u.id)).size).toBe(355);
    expect(new Set(UNIVERSITIES.map((u) => u.name)).size).toBe(355);
  });

  it("every entry is either numeric (sourced/existing) or null + not-published + formulaAssumed", () => {
    for (const u of UNIVERSITIES) {
      if (u.generalCutoff === null) {
        expect(u.cutoffStatus, u.id).toBe("not-published");
        expect(u.formulaAssumed, u.id).toBe(true);
        expect(u.cutoffSource, u.id).toBeUndefined();
      } else {
        expect(typeof u.generalCutoff, u.id).toBe("number");
        expect(["sourced", "existing"], u.id).toContain(u.cutoffStatus);
        if (u.cutoffStatus === "sourced") {
          expect(u.cutoffSource?.url.startsWith("https://www.jamb.gov.ng/"), u.id).toBe(true);
          expect(u.cutoffSource?.year, u.id).toBe(2020);
          expect(u.formulaAssumed, u.id).toBe(true);
        }
      }
    }
  });

  it("keeps the exact split: 112 sourced (JAMB 2020) / 40 existing / 203 not-published", () => {
    const by = (s?: string) => UNIVERSITIES.filter((u) => u.cutoffStatus === s).length;
    expect(by("sourced")).toBe(112);
    expect(by("existing")).toBe(40);
    expect(by("not-published")).toBe(203);
    expect(UNIVERSITIES.filter((u) => u.generalCutoff !== null)).toHaveLength(152);
  });

  it("keeps the original 40 schools' existing numeric values unchanged", () => {
    const v = (id: string) => getUniversity(id).generalCutoff;
    expect(v("unilag")).toBe(200);
    expect(v("ui")).toBe(200);
    expect(v("pau")).toBe(180);
    expect(v("lasu")).toBe(180);
    expect(v("covenant")).toBe(180);
    expect(v("lcu")).toBe(150);
    expect(v("caleb")).toBe(150);
  });

  it("predict() on a not-published university never claims a numeric general cutoff", () => {
    const uni = UNIVERSITIES.find((u) => u.cutoffStatus === "not-published")!;
    const r = predict(inputFor(uni.id, 160));
    expect(r.generalCutoff).toBeNull();
    expect(r.cutoffStatus).toBe("not-published");
    expect(r.formulaAssumed).toBe(true);
    const allText = [...r.weaknesses, ...r.recommendations].join(" ");
    expect(allText).not.toMatch(/general \d+ cutoff/);
  });

  it("predict() below the JAMB 150 benchmark on a not-published university flags the benchmark", () => {
    const uni = UNIVERSITIES.find((u) => u.cutoffStatus === "not-published")!;
    const r = predict(inputFor(uni.id, 140));
    expect(r.weaknesses.join(" ")).toContain("benchmark of 150");
    expect(r.weaknesses.join(" ")).toContain("No published general cutoff");
  });

  it("predict() on a sourced university surfaces the JAMB 2020 source year", () => {
    const uni = UNIVERSITIES.find((u) => u.cutoffStatus === "sourced")!;
    const r = predict(inputFor(uni.id, 200));
    expect(r.generalCutoff).toBe(uni.generalCutoff);
    expect(r.cutoffStatus).toBe("sourced");
    expect(r.cutoffSourceYear).toBe(2020);
  });

  it("web-sourced courses never get an invented cutoff from their title", () => {
    const c = toBaseCourse({
      id: "x1",
      code: "MBBS101",
      title: "Medicine & Surgery",
      department: "Medicine",
      level: 100,
      semester: 1,
      summary: "",
      notesUrl: "",
      sourceName: "Web",
      sourceTitle: "",
      sourceSnippet: "",
      createdAt: 0,
    } satisfies SourcedCourse);
    expect(c.cutoff).toBeNull();
  });
});
