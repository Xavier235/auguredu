import { describe, expect, it } from "vitest";
import { alphabeticalBy } from "@/lib/list-order";

describe("alphabetical list ordering", () => {
  it("sorts labels without changing the source list", () => {
    const options = ["WAEC", "JAMB", "NECO"];

    expect(alphabeticalBy(options, (label) => label)).toEqual(["JAMB", "NECO", "WAEC"]);
    expect(options).toEqual(["WAEC", "JAMB", "NECO"]);
  });

  it("sorts records by their visible label without case or number surprises", () => {
    const courses = [
      { code: "PHT 20", title: "Foundations" },
      { code: "PHT 3", title: "Anatomy" },
      { code: "PHT 2", title: "anatomy" },
    ];

    expect(alphabeticalBy(courses, (course) => `${course.code} ${course.title}`).map((course) => course.code)).toEqual([
      "PHT 2",
      "PHT 3",
      "PHT 20",
    ]);
  });
});