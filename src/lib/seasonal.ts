export type SeasonalTheme = "christmas" | "newyear" | null;

/**
 * Seasonal UI window.
 * - Christmas: Dec 25 only (as clarified 9 Dec 2026 — widens easily to 21–25 if needed)
 * - New Year: Jan 1 only (New Year's Day)
 *
 * Returns null outside those dates so nothing releases early.
 */
export function getSeasonalTheme(now: Date = new Date()): SeasonalTheme {
  const month = now.getMonth(); // 0 = Jan, 11 = Dec
  const day = now.getDate();
  if (month === 11 && day === 25) return "christmas";
  if (month === 0 && day === 1) return "newyear";
  return null;
}

export function seasonalStorageKey(theme: "christmas" | "newyear"): string {
  return `auguredu_seasonal_dismissed_${theme}`;
}

export function seasonalContent(theme: "christmas" | "newyear") {
  if (theme === "christmas") {
    return {
      eyebrow: "Season’s greetings",
      title: "Merry Christmas",
      body: "Wishing you calm focus and small wins in your studies this season. Augur is here when you’re ready.",
      cta: "Continue studying",
    };
  }
  return {
    eyebrow: "A fresh start",
    title: "Happy New Year",
    body: "New year, clear goals — let’s predict, plan and pace again. One small study win at a time.",
    cta: "Start the year",
  };
}
