import { describe, expect, it } from "vitest";
import { COURSES, DEPARTMENTS } from "@/lib/course-catalogue";
import { COURSE_LEVELS, COURSE_SOURCE, COURSE_DEPARTMENTS, NUC_COURSE_COUNT } from "@/data/courseSource";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { LIBRARY_INDEX } from "@/lib/library-catalogue";
import { LIBRARY } from "@/lib/library";

const LEVELS_100_400 = ["100", "200", "300", "400"] as const;

// Catalogue department ids, with "*" standing for General Studies entries.
const CATALOGUE_DEPT_IDS = [...DEPARTMENTS.map((d) => d.id), "*"];

describe("course catalogue coverage", () => {
  it("every department has courses at 100-400 level", () => {
    for (const deptId of CATALOGUE_DEPT_IDS) {
      for (const level of LEVELS_100_400) {
        const found = COURSES.filter((c) => c.department === deptId && c.level === level);
        expect(found.length, `${deptId} at ${level} level`).toBeGreaterThan(0);
      }
    }
  });

  it("every catalogue course carries an explicit semester", () => {
    for (const c of COURSES) {
      expect([1, 2], `${c.code} (${c.department})`).toContain(c.semester);
    }
  });

  it("no duplicate department + code pairs in the catalogue", () => {
    const seen = new Set<string>();
    for (const c of COURSES) {
      const key = `${c.department}|${c.code.toUpperCase()}`;
      expect(seen.has(key), key).toBe(false);
      seen.add(key);
    }
  });
});

describe("curated course source coverage", () => {
  it("has one entry per catalogue course", () => {
    expect(COURSE_SOURCE).toHaveLength(COURSES.length);
  });

  it("every department x 100-400 level has both semesters", () => {
    for (const dept of COURSE_DEPARTMENTS) {
      for (const level of [100, 200, 300, 400]) {
        const sems = new Set(
          COURSE_SOURCE.filter((c) => c.department === dept && c.level === level).map((c) => c.semester),
        );
        expect(sems.has(1), `${dept} ${level} semester 1`).toBe(true);
        expect(sems.has(2), `${dept} ${level} semester 2`).toBe(true);
      }
    }
  });

  it("department names align exactly with the catalogue (plus General Studies)", () => {
    const allowed = new Set([...DEPARTMENTS.map((d) => d.name), "General Studies"]);
    for (const dept of COURSE_DEPARTMENTS) {
      expect(allowed.has(dept), dept).toBe(true);
    }
  });

  it("includes 500 and 600 in COURSE_LEVELS", () => {
    expect(COURSE_LEVELS).toContain(500);
    expect(COURSE_LEVELS).toContain(600);
  });

  it("no duplicate department + code pairs", () => {
    const seen = new Set<string>();
    for (const c of COURSE_SOURCE) {
      const key = `${c.department}|${c.code.toUpperCase()}`;
      expect(seen.has(key), key).toBe(false);
      seen.add(key);
    }
  });

  it("every notesUrl is a specific https page on a public open-courseware host, never a bare homepage", () => {
    const allowedHosts = new Set([
      "openstax.org",
      "ocw.mit.edu",
      "learn.saylor.org",
      "en.wikiversity.org",
      "en.wikipedia.org",
    ]);
    const bareHomepages = new Set([
      "https://openstax.org",
      "https://openstax.org/",
      "https://ocw.mit.edu",
      "https://ocw.mit.edu/",
      "https://learn.saylor.org",
      "https://learn.saylor.org/",
      "https://en.wikiversity.org",
      "https://en.wikiversity.org/",
      "https://en.wikipedia.org",
      "https://en.wikipedia.org/",
    ]);
    for (const c of COURSE_SOURCE) {
      expect(c.notesUrl.startsWith("https://"), `${c.code} ${c.notesUrl}`).toBe(true);
      expect(bareHomepages.has(c.notesUrl), `${c.code} bare homepage ${c.notesUrl}`).toBe(false);
      const url = new URL(c.notesUrl);
      expect(allowedHosts.has(url.hostname), `${c.code} host ${url.hostname}`).toBe(true);
      expect(url.pathname.length, `${c.code} specific path`).toBeGreaterThan(1);
    }
  });
});

describe("university library index", () => {
  it("every entry carries a semester from the catalogue", () => {
    expect(LIBRARY_INDEX).toHaveLength(COURSES.length);
    for (const e of LIBRARY_INDEX) {
      expect([1, 2], `${e.id}`).toContain(e.semester);
    }
  });

  it("curated matching is by department + code, so each hand-written item matches exactly once", () => {
    const curated = LIBRARY_INDEX.filter((e) => e.curated);
    expect(curated).toHaveLength(LIBRARY.length);
    const curatedIds = new Set(curated.map((e) => e.curatedId));
    for (const item of LIBRARY) {
      expect(curatedIds.has(item.id), item.courseCode).toBe(true);
    }
  });

  it("a service course is only curated under its own department", () => {
    const underCsc = LIBRARY_INDEX.find((e) => e.departmentId === "csc" && e.code === "MTH 101");
    const underMth = LIBRARY_INDEX.find((e) => e.departmentId === "mth" && e.code === "MTH 101");
    expect(underCsc?.curated).toBe(false);
    expect(underMth?.curated).toBe(true);
  });
});

describe("curated list dedupe keys", () => {
  it("same code + title in different departments stays distinct (MTH 101/102, MCB 301)", () => {
    const byDeptCodeTitle = new Set(
      COURSE_SOURCE.map((c) => `${c.department}|${c.code.toUpperCase()}|${c.title.toLowerCase()}`),
    );
    expect(byDeptCodeTitle.size).toBe(COURSE_SOURCE.length);
    const mth101 = COURSE_SOURCE.filter((c) => c.code === "MTH 101").map((c) => c.department);
    expect(mth101).toEqual(expect.arrayContaining(["Computer Science", "Mathematics"]));
    const mcb301 = COURSE_SOURCE.filter((c) => c.code === "MCB 301").map((c) => c.department);
    expect(mcb301).toEqual(
      expect.arrayContaining(["Microbiology", "Medicine & Surgery (MBBS)"]),
    );
  });
});

describe("restored Philosophy department", () => {
  it("is a catalogue department in Arts with matching PHI courses in both lists", () => {
    const dept = DEPARTMENTS.find((d) => d.id === "phi");
    expect(dept).toEqual({ id: "phi", name: "Philosophy", faculty: "Arts" });
    const cat = COURSES.filter((c) => c.department === "phi");
    const src = COURSE_SOURCE.filter((c) => c.department === "Philosophy");
    expect(cat.length).toBeGreaterThanOrEqual(8);
    expect(src).toHaveLength(cat.length);
    const srcByCode = new Map(src.map((c) => [c.code, c]));
    for (const c of cat) {
      const s = srcByCode.get(c.code);
      expect(s, c.code).toBeTruthy();
      expect(s!.title, c.code).toBe(c.title);
      expect(s!.level, c.code).toBe(Number(c.level));
      expect(s!.semester, c.code).toBe(c.semester);
      expect(s!.faculty, c.code).toBe("Arts");
    }
    for (const level of [100, 200, 300, 400]) {
      const sems = new Set(src.filter((c) => c.level === level).map((c) => c.semester));
      expect(sems.has(1), `PHI ${level} semester 1`).toBe(true);
      expect(sems.has(2), `PHI ${level} semester 2`).toBe(true);
    }
  });
});

describe("restored departments from official outlines", () => {
  const restored = [
    { id: "agr", name: "Agriculture", faculty: "Agriculture" },
    { id: "baf", name: "Banking & Finance", faculty: "Management Sciences" },
    { id: "bot", name: "Botany", faculty: "Science" },
    { id: "mls", name: "Medical Laboratory Science", faculty: "Basic Medical Sciences" },
    { id: "soc", name: "Sociology", faculty: "Social Sciences" },
    { id: "sta", name: "Statistics", faculty: "Science" },
    { id: "zoo", name: "Zoology", faculty: "Science" },
  ];
  it("each restored dept is present with correct faculty and mirrored courses in both lists", () => {
    for (const dept of restored) {
      const found = DEPARTMENTS.find((d) => d.id === dept.id);
      expect(found, dept.id).toEqual({ id: dept.id, name: dept.name, faculty: dept.faculty });
      const cat = COURSES.filter((c) => c.department === dept.id);
      const src = COURSE_SOURCE.filter((c) => c.department === dept.name);
      expect(cat.length, dept.name).toBe(10);
      expect(src, dept.name).toHaveLength(cat.length);
      const srcByCode = new Map(src.map((c) => [c.code, c]));
      for (const c of cat) {
        const s = srcByCode.get(c.code);
        expect(s, c.code).toBeTruthy();
        expect(s!.title, c.code).toBe(c.title);
        expect(s!.level, c.code).toBe(Number(c.level));
        expect(s!.semester, c.code).toBe(c.semester);
        expect(s!.faculty, c.code).toBe(dept.faculty);
      }
      for (const level of [100, 200, 300, 400]) {
        const sems = new Set(src.filter((c) => c.level === level).map((c) => c.semester));
        expect(sems.has(1), `${dept.name} ${level} semester 1`).toBe(true);
        expect(sems.has(2), `${dept.name} ${level} semester 2`).toBe(true);
      }
    }
  });
});

describe("home course count (drift-proof)", () => {
  it("derived count matches catalogue, curated source and library", () => {
    expect(NUC_COURSE_COUNT).toBe(COURSES.length);
    expect(COURSE_SOURCE).toHaveLength(COURSES.length);
    expect(LIBRARY_INDEX).toHaveLength(COURSES.length);
    expect(NUC_COURSE_COUNT).toBeGreaterThan(0);
  });

  it("home copy derives the number instead of hard-coding a stale literal", () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const indexSrc = readFileSync(join(here, "../routes/index.tsx"), "utf8");
    const poppySrc = readFileSync(join(here, "../components/poppy-landing.tsx"), "utf8");
    expect(indexSrc).not.toMatch(/\b\d+\s+NUC courses/);
    expect(indexSrc).toContain("NUC_COURSE_COUNT");
    expect(poppySrc).not.toMatch(/\b\d+\s+NUC courses/);
    expect(poppySrc).toContain("courseCount");
  });
});
