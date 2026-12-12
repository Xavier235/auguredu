import { UNIVERSITIES, type University } from "./predictor";

/**
 * Shared university ordering + search for every picker on the site.
 *
 * Lists are alphabetical A–Z by name by default. Search matches, case- and
 * punctuation-insensitively:
 *  - a substring of the full name ("Lagos", "Ahmadu", "Nsukka"),
 *  - a partial word ("lag", "ahm"),
 *  - the university's short name ("UNILAG", "FUTMinna"), and
 *  - common abbreviations (see COMMON_ALIASES), plus a mechanical
 *    initialism generated from the significant words of the name.
 */

const STOP_WORDS = new Set(["of", "the", "and"]);

/** Well-known abbreviations that are not derivable from the name's initials. */
export const COMMON_ALIASES: Record<string, string[]> = {
  unilag: ["UNILAG"],
  ui: ["UI"],
  oau: ["OAU"],
  unn: ["UNN"],
  abu: ["ABU"],
  uniben: ["UNIBEN"],
  unilorin: ["UNILORIN"],
  unimaid: ["UNIMAID"],
  unijos: ["UNIJOS"],
  uniport: ["UNIPORT"],
  unical: ["UNICAL"],
  futa: ["FUTA"],
  futminna: ["FUT Minna", "FUTMINNA"],
  futo: ["FUTO"],
  funaab: ["FUNAAB"],
  lasu: ["LASU"],
  lautech: ["LAUTECH"],
  abuad: ["ABUAD"],
};

export function normalizeUniversityText(text: string): string {
  return text
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['\u2019]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function compact(text: string): string {
  return normalizeUniversityText(text).replace(/ /g, "");
}

/** First letters of the name's significant words (skips of/the/and). */
export function universityInitialism(name: string): string {
  return normalizeUniversityText(name)
    .split(" ")
    .filter((w) => w && !STOP_WORDS.has(w))
    .map((w) => w[0])
    .join("");
}

export function compareUniversitiesByName(
  a: { name: string; shortName?: string; id?: string },
  b: { name: string; shortName?: string; id?: string },
): number {
  const byName = a.name.localeCompare(b.name, "en", { sensitivity: "base" });
  if (byName !== 0) return byName;
  const byShort = (a.shortName ?? "").localeCompare(b.shortName ?? "", "en", {
    sensitivity: "base",
  });
  if (byShort !== 0) return byShort;
  return (a.id ?? "").localeCompare(b.id ?? "");
}

/** A copy of the list ordered A–Z by university name. */
export function sortUniversities<T extends { name: string }>(list: readonly T[]): T[] {
  return [...list].sort(compareUniversitiesByName);
}

/** The full static registry, alphabetical A–Z. */
export const SORTED_UNIVERSITIES: University[] = sortUniversities(UNIVERSITIES);

function matchScore<T extends University>(query: string, u: T): number {
  const q = normalizeUniversityText(query);
  const qCompact = q.replace(/ /g, "");
  if (!q || !qCompact) return 0;
  const nameN = normalizeUniversityText(u.name);
  const words = nameN.split(" ").filter(Boolean);
  const shortCompact = compact(u.shortName ?? "");
  const aliases = (COMMON_ALIASES[u.id] ?? []).map(compact);
  const initialism = universityInitialism(u.name);

  if (nameN === q || shortCompact === qCompact || aliases.includes(qCompact)) return 100;
  if (nameN.startsWith(q)) return 90;
  if (shortCompact.startsWith(qCompact) || aliases.some((a) => a.startsWith(qCompact))) return 80;
  const tokens = q.split(" ").filter(Boolean);
  if (tokens.length === 1 && words.some((w) => w === tokens[0] || w.startsWith(tokens[0]))) return 70;
  if (nameN.includes(q)) return 60;
  if (
    tokens.length > 0 &&
    tokens.every((tok) => words.some((w) => w === tok || w.startsWith(tok) || w.includes(tok)))
  )
    return 50;
  if (initialism === qCompact || initialism.startsWith(qCompact)) return 40;
  if (nameN.replace(/ /g, "").includes(qCompact)) return 30;
  return 0;
}

/**
 * Universities matching `query`, best matches first, alphabetical within a
 * score tier. An empty query returns the whole list A–Z.
 */
export function searchUniversities<T extends University>(
  query: string,
  list: readonly T[] = UNIVERSITIES as unknown as readonly T[],
): T[] {
  if (!normalizeUniversityText(query)) return sortUniversities(list);
  return list
    .map((u) => ({ u, score: matchScore(query, u) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || compareUniversitiesByName(a.u, b.u))
    .map((r) => r.u);
}

/** The single best match for a query (exact/abbreviation hits only score 100). */
export function findUniversity<T extends University>(
  query: string,
  list: readonly T[] = UNIVERSITIES as unknown as readonly T[],
): T | undefined {
  const hits = searchUniversities(query, list);
  return hits[0];
}
