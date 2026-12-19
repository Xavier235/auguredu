import { describe, expect, it } from "vitest";
import { LIBRARY_INDEX } from "./library-catalogue";
import { LIBRARY } from "./library";
import { buildBuiltinReading, hasTopicModule, resolveReading } from "./library-readings";

const nonCurated = LIBRARY_INDEX.filter((e) => !e.curatedId);
const curatedEntries = LIBRARY_INDEX.filter((e) => e.curatedId);

describe("built-in library readings", () => {
  it("covers every non-curated catalogue entry with a topic module", () => {
    expect(LIBRARY_INDEX.length).toBe(403);
    expect(curatedEntries.length).toBe(12);
    expect(nonCurated.length).toBe(391);
    const missing = nonCurated
      .filter((e) => !hasTopicModule(e))
      .map((e) => `${e.id} ${e.code} ${e.title}`);
    expect(missing).toEqual([]);
  });

  it("resolves readable content for every entry, guest-safe with no user or AI call", () => {
    for (const entry of LIBRARY_INDEX) {
      const reading = resolveReading(entry);
      expect(reading.summary.trim().length, entry.id).toBeGreaterThan(20);
      expect(reading.sections.length, entry.id).toBeGreaterThanOrEqual(4);
      for (const section of reading.sections) {
        expect(section.heading.trim().length, entry.id).toBeGreaterThan(0);
        expect(section.body.trim().length, entry.id).toBeGreaterThan(120);
      }
      expect(reading.quiz.length, entry.id).toBeGreaterThanOrEqual(3);
      for (const q of reading.quiz) {
        expect(q.explanation.trim().length, entry.id).toBeGreaterThan(10);
        expect(q.options.length, entry.id).toBeGreaterThanOrEqual(3);
        expect(new Set(q.options).size, entry.id).toBe(q.options.length);
        expect(q.answer >= 0 && q.answer >= 0, entry.id).toBe(true);
        expect(q.answer >= q.options.length, entry.id).toBe(false);
      }
      if (!entry.curatedId) {
        expect(reading.keyTerms.length, entry.id).toBeGreaterThanOrEqual(4);
        expect(reading.examTips.length, entry.id).toBeGreaterThanOrEqual(3);
        for (const q of reading.quiz) {
          expect(q.explanation.trim().length, entry.id).toBeGreaterThan(10);
        }
        for (const section of reading.sections) {
          expect(section.body.trim().length, entry.id).toBeGreaterThan(180);
        }
      }
    }
  });

  it("builds readings synchronously without sign-in for sample added courses", () => {
    const samples = LIBRARY_INDEX.filter(
      (e) =>
        !e.curatedId &&
        ((e.departmentId === "nsc" && e.code === "NSC 101") ||
          (e.departmentId === "pha" && e.code === "PHA 101") ||
          (e.departmentId === "eee" && e.code === "EEE 101") ||
          (e.departmentId === "mcb" && e.code === "MCB 101") ||
          (e.departmentId === "gst" && e.code === "GST 103")),
    );
    expect(samples.length).toBe(5);
    for (const entry of samples) {
      const reading = buildBuiltinReading(entry);
      expect(reading.sections.length, entry.id).toBeGreaterThanOrEqual(4);
      expect(reading.quiz.length, entry.id).toBeGreaterThanOrEqual(3);
      expect(reading.sections[0].body, entry.id).toContain(entry.code);
    }
  });

  it("keeps first-section bodies unique across non-curated entries", () => {
    const firstBodies = nonCurated.map((e) => buildBuiltinReading(e).sections[0].body);
    expect(new Set(firstBodies).size).toBe(firstBodies.length);
  });

  it("varies correct-answer positions across entries", () => {
    const positions = new Set(nonCurated.map((e) => buildBuiltinReading(e).quiz[0].answer));
    expect(positions.size).toBeGreaterThan(1);
  });

  it("still resolves curated entries to their hand-written items", () => {
    for (const entry of curatedEntries) {
      const item = LIBRARY.find((i) => i.id === entry.curatedId);
      expect(item, entry.id).toBeTruthy();
      const reading = resolveReading(entry);
      expect(reading.summary, entry.id).toBe(item!.summary);
      expect(reading.sections, entry.id).toEqual(item!.sections);
      expect(reading.quiz.length, entry.id).toBe(item!.quiz.length);
    }
  });
  it("resolves every restored department course to guest-readable content", () => {
    const restored = [
      { id: "agr", name: "Agriculture" },
      { id: "baf", name: "Banking & Finance" },
      { id: "bot", name: "Botany" },
      { id: "mls", name: "Medical Laboratory Science" },
      { id: "soc", name: "Sociology" },
      { id: "sta", name: "Statistics" },
      { id: "zoo", name: "Zoology" },
    ];
    for (const dept of restored) {
      const entries = LIBRARY_INDEX.filter((e) => e.departmentId === dept.id);
      expect(entries.length, dept.name).toBe(10);
      for (const entry of entries) {
        expect(entry.curatedId, entry.id).toBeFalsy();
        const reading = buildBuiltinReading(entry);
        expect(reading.summary.trim().length, entry.id).toBeGreaterThan(20);
        expect(reading.sections.length, entry.id).toBeGreaterThanOrEqual(4);
        expect(reading.keyTerms.length, entry.id).toBeGreaterThanOrEqual(4);
        expect(reading.examTips.length, entry.id).toBeGreaterThanOrEqual(3);
        expect(reading.quiz.length, entry.id).toBeGreaterThanOrEqual(3);
        for (const q of reading.quiz) {
          expect(q.explanation.trim().length, entry.id).toBeGreaterThan(10);
        }
      }
    }
  });

  it("resolves every restored Philosophy course to guest-readable content", () => {
    const phi = LIBRARY_INDEX.filter((e) => e.departmentId === "phi");
    expect(phi).toHaveLength(11);
    for (const entry of phi) {
      expect(entry.curatedId, entry.id).toBeFalsy();
      const reading = buildBuiltinReading(entry);
      expect(reading.summary.trim().length, entry.id).toBeGreaterThan(20);
      expect(reading.sections.length, entry.id).toBeGreaterThanOrEqual(4);
      expect(reading.keyTerms.length, entry.id).toBeGreaterThanOrEqual(4);
      expect(reading.examTips.length, entry.id).toBeGreaterThanOrEqual(3);
      expect(reading.quiz.length, entry.id).toBeGreaterThanOrEqual(3);
    }
  });

});
