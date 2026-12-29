import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { tourEncouragement, tourStopsLeft, TOUR_BURST } from "./tour-fun";

// First-login tour made fun (29 Dec 2026): friendlier progress words, a
// slide-in per stop, and one small burst on the last stop. The tour's own
// behaviour is unchanged — Next/Back still persist the step, and
// "Take me there" still saves the step before navigating (reference 84),
// so leaving halfway resumes on the same stop.
describe("tourEncouragement / tourStopsLeft", () => {
  it("stays plain for a one-stop tour", () => {
    expect(tourEncouragement(0, 1)).toContain("One quick stop");
    expect(tourStopsLeft(0, 1)).toBe("Tour complete");
    expect(tourEncouragement(0, 0)).toContain("One quick stop");
  });

  it("cheers the start, the middle and the finish", () => {
    expect(tourEncouragement(0, 12)).toContain("quick peek");
    expect(tourEncouragement(2, 12)).toContain("keep tapping Next");
    expect(tourEncouragement(8, 12)).toContain("flying through");
    expect(tourEncouragement(10, 12)).toContain("One more after this");
    expect(tourEncouragement(11, 12)).toContain("Last stop");
  });

  it("counts stops left after the current one", () => {
    expect(tourStopsLeft(0, 12)).toBe("11 stops left after this");
    expect(tourStopsLeft(10, 12)).toBe("1 stop left after this");
    expect(tourStopsLeft(11, 12)).toContain("Tour complete");
  });

  it("clamps out-of-range steps instead of inventing stops", () => {
    expect(tourEncouragement(99, 12)).toContain("Last stop");
    expect(tourStopsLeft(99, 12)).toContain("Tour complete");
    expect(tourEncouragement(-3, 12)).toContain("quick peek");
  });

  it("gives the last stop one fixed burst of dots", () => {
    expect(TOUR_BURST.length).toBeGreaterThanOrEqual(10);
    for (const p of TOUR_BURST) {
      expect(Math.abs(p.dx) + Math.abs(p.dy)).toBeGreaterThan(0);
      expect(p.color).toContain("oklch");
    }
  });
});

describe("first-login tutorial wiring (source check)", () => {
  const tour = readFileSync(join(process.cwd(), "src/components/first-login-tutorial.tsx"), "utf8");
  const css = readFileSync(join(process.cwd(), "src/styles.css"), "utf8");

  it("slides each stop in from the side you came from and pops its icon", () => {
    expect(tour).toContain('setDir("next")');
    expect(tour).toContain('setDir("back")');
    expect(tour).toContain("augur-tour-in-next");
    expect(tour).toContain("augur-tour-in-back");
    expect(tour).toContain("augur-tour-icon");
    expect(tour).toContain("augur-tour-sheet");
  });

  it("keeps reference 84 resume behaviour: Take me there saves the step first", () => {
    expect(tour).toContain("onClick={() => { persist(step); goTo(S.to); }}");
    expect(tour).toContain("Take me there");
    // Next/Back still persist before moving.
    expect(tour).toContain("const n = step + 1; setDir(\"next\"); persist(n);");
    expect(tour).toContain("const n = Math.max(step - 1, 0); setDir(\"back\"); persist(n);");
  });

  it("shows the burst only on the last stop, with the cheers live region", () => {
    expect(tour).toContain("{last && (");
    expect(tour).toContain("TOUR_BURST.map");
    expect(tour).toContain('aria-live="polite"');
    expect(tour).toContain("tourEncouragement(step, STEPS.length)");
    expect(tour).toContain("tourStopsLeft(step, STEPS.length)");
  });

  it("stills every tour animation under prefers-reduced-motion (no looping)", () => {
    for (const name of ["augur-tour-sheet-in", "augur-tour-in-next", "augur-tour-in-back", "augur-tour-icon-pop", "augur-tour-burst"]) {
      expect(css).toContain(`@keyframes ${name}`);
    }
    const stillLine = css.split("\n").find((l) => l.includes("animation: none") && l.includes("augur-tour-sheet"));
    expect(stillLine).toBeTruthy();
    expect(stillLine).toContain(".augur-tour-burst-piece");
    expect(css).toContain(".augur-tour-burst-piece { opacity: 0; }");
  });

  it("ships with the v70 service-worker bump, both copies in sync", () => {
    const sw = readFileSync(join(process.cwd(), "public/sw.js"), "utf8");
    const warm = readFileSync(join(process.cwd(), "src/lib/offline-warmup.ts"), "utf8");
    expect(sw).toContain('const CORE_CACHE = "augur-core-v70"');
    expect(sw).toContain('const RUNTIME_CACHE = "augur-runtime-v70"');
    expect(warm).toContain('"augur-runtime-v70"');
  });
});
