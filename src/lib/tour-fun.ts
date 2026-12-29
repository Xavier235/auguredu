// First-login tour sparkle (29 Dec 2026): plain, friendly progress words
// and one small last-stop burst. Pure helpers so the wording stays testable
// without rendering the signed-in tour. No real progress, points or rewards
// are invented here — these words only describe where you are in the tour.

function clampStep(step: number, total: number): number {
  const t = Math.max(0, Math.floor(total) || 0);
  if (t === 0) return 0;
  const s = Math.floor(step) || 0;
  return Math.min(Math.max(s, 0), t - 1);
}

/** Short cheer for the current stop. Same meaning at every position. */
export function tourEncouragement(step: number, total: number): string {
  const t = Math.max(0, Math.floor(total) || 0);
  if (t <= 1) return "One quick stop — then you are in.";
  const s = clampStep(step, t);
  const leftAfterThis = t - s - 1;
  if (leftAfterThis === 0) return "Last stop — you made it to the end of the tour.";
  if (leftAfterThis === 1) return "One more after this — nearly there.";
  if (s === 0) return "Let\u2019s take a quick peek around.";
  if (s < t / 2) return "Nice start — keep tapping Next.";
  return "You\u2019re flying through this — keep going.";
}

/** How many stops are left after the current one, in plain words. */
export function tourStopsLeft(step: number, total: number): string {
  const t = Math.max(0, Math.floor(total) || 0);
  if (t <= 1) return "Tour complete";
  const left = t - clampStep(step, t) - 1;
  if (left <= 0) return "Tour complete — press Finish when ready";
  if (left === 1) return "1 stop left after this";
  return `${left} stops left after this`;
}

export type TourBurstPiece = { dx: number; dy: number; delay: number; color: string };

// One short outward burst on the last stop only (dots fly out, fade, and
// stop — nothing loops). Colours reuse the site sunset family.
export const TOUR_BURST: TourBurstPiece[] = [
  { dx: -52, dy: -34, delay: 0, color: "oklch(0.68 0.19 38)" },
  { dx: -30, dy: -52, delay: 40, color: "oklch(0.70 0.14 200)" },
  { dx: -6, dy: -58, delay: 80, color: "oklch(0.58 0.18 285)" },
  { dx: 22, dy: -50, delay: 30, color: "oklch(0.72 0.18 320)" },
  { dx: 48, dy: -30, delay: 70, color: "oklch(0.68 0.19 38)" },
  { dx: 58, dy: -4, delay: 10, color: "oklch(0.80 0.15 85)" },
  { dx: 50, dy: 24, delay: 60, color: "oklch(0.70 0.14 200)" },
  { dx: 24, dy: 44, delay: 20, color: "oklch(0.58 0.18 285)" },
  { dx: -4, dy: 52, delay: 90, color: "oklch(0.72 0.18 320)" },
  { dx: -32, dy: 40, delay: 50, color: "oklch(0.80 0.15 85)" },
  { dx: -56, dy: 16, delay: 100, color: "oklch(0.68 0.19 38)" },
  { dx: -58, dy: -14, delay: 0, color: "oklch(0.70 0.14 200)" },
];
