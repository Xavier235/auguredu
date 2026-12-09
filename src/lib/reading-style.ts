/**
 * Adaptive reading profile — usage-signal based, stored locally for now.
 * Signals: tool taps (quiz vs notes vs chat vs exam), time of day,
 * short/deep preference override. Derived: readingSpeed, format, focus.
 * No server ML model; copy stays honest: "Adapts to how you read".
 */
export type ReadingFormat = "concise" | "detailed" | "quiz" | "unseen";
export type ReadingSpeed = "fast" | "slow" | "unseen";
export type ReadingFocus = "cram" | "steady" | "unseen";

export type ReadingStyle = {
  taps: { quiz: number; notes: number; chat: number; exam: number };
  hours: number[]; // hours of day seen (0-23)
  pref: "short" | "deep" | null; // manual override, one-tap toggle
  updatedAt: number;
};

const KEY = "auguredu_reading_style_v1";

const blank = (): ReadingStyle => ({
  taps: { quiz: 0, notes: 0, chat: 0, exam: 0 },
  hours: [],
  pref: null,
  updatedAt: 0,
});

export function loadStyle(): ReadingStyle {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return blank();
    const s = { ...blank(), ...JSON.parse(raw) } as ReadingStyle;
    s.taps = { ...blank().taps, ...(s.taps || {}) };
    return s;
  } catch {
    return blank();
  }
}

export function saveStyle(s: ReadingStyle) {
  try {
    s.updatedAt = Date.now();
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {}
}

export function recordTap(kind: keyof ReadingStyle["taps"]) {
  const s = loadStyle();
  s.taps[kind] = (s.taps[kind] || 0) + 1;
  const h = new Date().getHours();
  if (!s.hours.includes(h)) s.hours = [...s.hours.slice(-5), h];
  saveStyle(s);
}

export function setPref(pref: "short" | "deep" | null) {
  const s = loadStyle();
  s.pref = pref;
  saveStyle(s);
}

export function deriveFormat(s: ReadingStyle): ReadingFormat {
  if (s.pref === "short") return "concise";
  if (s.pref === "deep") return "detailed";
  const { quiz, notes } = s.taps;
  if (quiz > notes && quiz > 0) return "quiz";
  if (notes > 0) return "detailed";
  return "unseen";
}

export function deriveSpeed(s: ReadingStyle): ReadingSpeed {
  const total = s.taps.quiz + s.taps.notes + s.taps.chat + s.taps.exam;
  if (total === 0) return "unseen";
  // Many quick taps in a row reads as fast; few reads as slow/detailed.
  return total >= 5 ? "fast" : "slow";
}

export function deriveFocus(s: ReadingStyle): ReadingFocus {
  const day = new Date().getHours();
  if (s.hours.includes(day)) {
    const late = s.hours.some((h) => h >= 22 || h <= 2);
    if (late) return "cram";
  }
  const total = s.taps.quiz + s.taps.notes + s.taps.chat + s.taps.exam;
  return total >= 3 ? "steady" : "unseen";
}
