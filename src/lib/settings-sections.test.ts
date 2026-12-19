import { describe, expect, it } from "vitest";
import { SETTINGS_SECTIONS, settingsSectionHref } from "./settings-sections";
import { EMPTY_PROFILE, splitList, studyProfileSummary } from "./study-profile";

describe("settings sections", () => {
  it("lists every section once, in page order, with a jump link each", () => {
    const ids = SETTINGS_SECTIONS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual([
      "account",
      "profile-basics",
      "security",
      "study-profile",
      "preferences",
      "privacy-help",
      "help-tour",
      "your-data",
      "session",
    ]);
    for (const section of SETTINGS_SECTIONS) {
      expect(section.label.trim().length).toBeGreaterThan(0);
      expect(settingsSectionHref(section.id)).toBe(`#${section.id}`);
    }
  });

  it("keeps the session/sign-out section last", () => {
    expect(SETTINGS_SECTIONS[SETTINGS_SECTIONS.length - 1]?.id).toBe("session");
  });
});

describe("study profile helpers", () => {
  it("splits course lists on commas, newlines and semicolons, uppercased", () => {
    expect(splitList("csc 201, mth 201\ngst 202; phy 201")).toEqual([
      "CSC 201",
      "MTH 201",
      "GST 202",
      "PHY 201",
    ]);
    expect(splitList("")).toEqual([]);
    expect(splitList(null as unknown as string)).toEqual([]);
  });

  it("summarises a profile in one line and leaves an empty one blank", () => {
    expect(
      studyProfileSummary({
        ...EMPTY_PROFILE,
        school: "University of Lagos",
        department: "Computer Science",
        level: "300",
      }),
    ).toBe("University of Lagos · Computer Science · 300 level");
    expect(studyProfileSummary({ ...EMPTY_PROFILE, level: "" })).toBe("");
  });
});
