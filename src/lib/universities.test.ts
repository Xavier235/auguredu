import { describe, expect, it } from "vitest";
import { UNIVERSITIES } from "@/lib/predictor";
import {
  SORTED_UNIVERSITIES,
  findUniversity,
  searchUniversities,
  sortUniversities,
  universityInitialism,
} from "@/lib/universities";

const ids = (q: string) => searchUniversities(q).map((u) => u.id);

describe("university ordering", () => {
  it("SORTED_UNIVERSITIES is the full 355 registry in A–Z name order", () => {
    expect(SORTED_UNIVERSITIES).toHaveLength(355);
    const names = SORTED_UNIVERSITIES.map((u) => u.name);
    for (let i = 1; i < names.length; i++) {
      expect(names[i - 1].localeCompare(names[i], "en", { sensitivity: "base" }), names[i]).toBeLessThanOrEqual(0);
    }
  });

  it("sortUniversities does not mutate its input", () => {
    const before = UNIVERSITIES.map((u) => u.id);
    const sorted = sortUniversities(UNIVERSITIES);
    expect(UNIVERSITIES.map((u) => u.id)).toEqual(before);
    expect(sorted).toHaveLength(355);
    expect(sorted.map((u) => u.name)).toEqual(SORTED_UNIVERSITIES.map((u) => u.name));
  });

  it("an empty query returns the whole alphabetical list", () => {
    const all = searchUniversities("");
    expect(all).toHaveLength(355);
    expect(all.map((u) => u.name)).toEqual(SORTED_UNIVERSITIES.map((u) => u.name));
  });
});

describe("university search — words, partials, abbreviations", () => {
  it("finds universities by any word in the name", () => {
    expect(ids("Lagos")).toContain("unilag");
    expect(ids("Lagos")).toContain("lasu");
    expect(ids("Ahmadu")).toContain("abu");
    expect(ids("Nsukka")).toContain("unn");
    expect(findUniversity("Nsukka")?.id).toBe("unn");
  });

  it("finds universities by partial letters", () => {
    expect(ids("lag")).toContain("unilag");
    expect(ids("ahm")).toContain("abu");
    expect(ids("nsuk")).toContain("unn");
  });

  it("finds universities by common abbreviation", () => {
    expect(findUniversity("UNILAG")?.id).toBe("unilag");
    expect(findUniversity("LASU")?.id).toBe("lasu");
    expect(findUniversity("UI")?.id).toBe("ui");
    expect(findUniversity("ABU")?.id).toBe("abu");
    expect(findUniversity("OAU")?.id).toBe("oau");
    expect(findUniversity("UNN")?.id).toBe("unn");
    expect(findUniversity("FUTA")?.id).toBe("futa");
    expect(findUniversity("FUT Minna")?.id).toBe("futminna");
    expect(findUniversity("FUTMINNA")?.id).toBe("futminna");
  });

  it("is case-, space- and punctuation-insensitive", () => {
    expect(findUniversity("  uNiLaG ")?.id).toBe("unilag");
    expect(findUniversity("university-of   lagos")?.id).toBe("unilag");
    expect(findUniversity("LAGOS STATE UNIVERSITY")?.id).toBe("lasu");
  });

  it("generates a mechanical initialism from significant name words", () => {
    expect(universityInitialism("Ahmadu Bello University")).toBe("abu");
    expect(universityInitialism("Obafemi Awolowo University")).toBe("oau");
    expect(ids("oau")).toContain("oau");
  });

  it("returns nothing for gibberish", () => {
    expect(searchUniversities("zzzzqq")).toEqual([]);
  });
});
