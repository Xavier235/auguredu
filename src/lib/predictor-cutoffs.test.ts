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

const KEPT_EXISTING_IDS = [
  "absu",
  "delsu",
  "fuoye",
  "futa",
  "futminna",
  "futo",
  "kasu",
  "rsu",
  "unical",
  "uniport",
];

describe("predictor cutoff honesty — JAMB 2026 first, then 2020, existing, or not published", () => {
  it("has exactly 355 unique universities", () => {
    expect(UNIVERSITIES).toHaveLength(355);
    expect(new Set(UNIVERSITIES.map((u) => u.id)).size).toBe(355);
    expect(new Set(UNIVERSITIES.map((u) => u.name)).size).toBe(355);
  });

  it("every entry is honest: numeric sourced/existing or null + not-published + formulaAssumed", () => {
    for (const u of UNIVERSITIES) {
      if (u.generalCutoff === null) {
        expect(u.cutoffStatus, u.id).toBe("not-published");
        expect(u.formulaAssumed, u.id).toBe(true);
        expect(u.cutoffSource, u.id).toBeUndefined();
      } else {
        expect(typeof u.generalCutoff, u.id).toBe("number");
        expect(u.generalCutoff!, u.id).toBeGreaterThanOrEqual(150);
        expect(["sourced", "existing"], u.id).toContain(u.cutoffStatus);
        if (u.cutoffStatus === "sourced") {
          expect(u.cutoffSource?.url.startsWith("https://www.jamb.gov.ng/"), u.id).toBe(true);
          expect([2026, 2020], u.id).toContain(u.cutoffSource?.year);
        } else {
          expect(u.cutoffSource, u.id).toBeUndefined();
        }
      }
    }
  });

  it("locks the exact split: 136 sourced JAMB 2026 / 60 sourced JAMB 2020 / 10 existing / 149 not-published", () => {
    const sourced2026 = UNIVERSITIES.filter(
      (u) => u.cutoffStatus === "sourced" && u.cutoffSource?.year === 2026,
    );
    const sourced2020 = UNIVERSITIES.filter(
      (u) => u.cutoffStatus === "sourced" && u.cutoffSource?.year === 2020,
    );
    expect(sourced2026).toHaveLength(136);
    expect(sourced2020).toHaveLength(60);
    expect(UNIVERSITIES.filter((u) => u.cutoffStatus === "existing")).toHaveLength(10);
    expect(UNIVERSITIES.filter((u) => u.cutoffStatus === "not-published")).toHaveLength(149);
    expect(UNIVERSITIES.filter((u) => u.generalCutoff !== null)).toHaveLength(206);
  });

  it("keeps exactly the 10 original entries with no credible 2026 value as existing", () => {
    const existingIds = UNIVERSITIES.filter((u) => u.cutoffStatus === "existing")
      .map((u) => u.id)
      .sort();
    expect(existingIds).toEqual(KEPT_EXISTING_IDS);
    expect(getUniversity("futa").generalCutoff).toBe(180);
    expect(getUniversity("futminna").generalCutoff).toBe(170);
    expect(getUniversity("futo").generalCutoff).toBe(180);
  });

  it("supersedes original entries with their JAMB 2026 submitted minimum", () => {
    const v = (id: string) => getUniversity(id).generalCutoff;
    expect(v("unilag")).toBe(200);
    expect(v("ui")).toBe(200);
    expect(v("pau")).toBe(220);
    expect(v("lasu")).toBe(195);
    expect(v("covenant")).toBe(200);
    expect(v("lcu")).toBe(160);
    expect(v("caleb")).toBe(160);
    expect(v("funaab")).toBe(160);
    for (const id of ["pau", "lasu", "covenant"]) {
      const u = getUniversity(id);
      expect(u.cutoffStatus, id).toBe("sourced");
      expect(u.cutoffSource?.year, id).toBe(2026);
    }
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

  it("predict() below the JAMB 2026 benchmark on a not-published university flags it", () => {
    const uni = UNIVERSITIES.find((u) => u.cutoffStatus === "not-published")!;
    const r = predict(inputFor(uni.id, 140));
    expect(r.weaknesses.join(" ")).toContain("2026 national benchmark of 150");
    expect(r.weaknesses.join(" ")).toContain("No published general cutoff");
  });

  it("predict() on a JAMB 2026-sourced university surfaces year 2026", () => {
    const r = predict(inputFor("unilag", 220));
    expect(r.generalCutoff).toBe(200);
    expect(r.cutoffStatus).toBe("sourced");
    expect(r.cutoffSourceYear).toBe(2026);
  });

  it("predict() on a retained JAMB 2020-sourced university still surfaces year 2020", () => {
    const uni = getUniversity("federal-university-gashua-yobe");
    expect(uni.cutoffStatus).toBe("sourced");
    expect(uni.cutoffSource?.year).toBe(2020);
    const r = predict(inputFor(uni.id, 200));
    expect(r.generalCutoff).toBe(uni.generalCutoff);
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
