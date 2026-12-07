import type { BaseCourse, University } from "./predictor";
import type { CourseSourceEntry } from "../data/courseSource";

export type SourcedUniversity = {
  id: string;
  name: string;
  shortName: string;
  type: "Federal" | "State" | "Private";
  state: string;
  sourceName: string;
  sourceUrl: string;
  sourceTitle: string;
  sourceSnippet: string;
  createdAt: number;
};

export type SourcedCourse = {
  id: string;
  code: string;
  title: string;
  department: string;
  level: number;
  semester: 1 | 2;
  summary: string;
  notesUrl: string;
  sourceName: string;
  sourceTitle: string;
  sourceSnippet: string;
  createdAt: number;
};

const UNIVERSITY_KEY = "auguredu_sourced_universities_v1";
const COURSE_KEY = "auguredu_sourced_courses_v1";

export function slugify(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "sourced-item";
}

function readList<T>(key: string): T[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeList<T>(key: string, items: T[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // localStorage may be unavailable in private mode; the UI still works for the session.
  }
}

function uniqueBy<T>(items: T[], key: (item: T) => string): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    const k = key(item).toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(item);
  }
  return out;
}

export function loadDynamicUniversities(): SourcedUniversity[] {
  return readList<SourcedUniversity>(UNIVERSITY_KEY);
}

export function loadDynamicCourses(): SourcedCourse[] {
  return readList<SourcedCourse>(COURSE_KEY);
}

export function addDynamicUniversity(entry: SourcedUniversity): SourcedUniversity[] {
  const next = uniqueBy(
    [...loadDynamicUniversities().filter((u) => u.id !== entry.id && u.name.toLowerCase() !== entry.name.toLowerCase()), entry],
    (u) => u.id,
  );
  writeList(UNIVERSITY_KEY, next);
  return next;
}

export function addDynamicCourse(entry: SourcedCourse): SourcedCourse[] {
  const next = uniqueBy(
    [
      ...loadDynamicCourses().filter(
        (c) => c.id !== entry.id && !(entry.code && c.code.toLowerCase() === entry.code.toLowerCase()),
      ),
      entry,
    ],
    (c) => c.id,
  );
  writeList(COURSE_KEY, next);
  return next;
}

export function toUniversity(entry: SourcedUniversity): University {
  return {
    id: entry.id,
    name: entry.name,
    shortName: entry.shortName || entry.name,
    type: entry.type,
    state: entry.state || "Nigeria",
    formula: { jamb: 50, postUtme: 30, oLevel: 20 },
    competitivenessMod: 0,
    indigeneBonus: 0,
    generalCutoff: 180,
    notes: `Sourced online from ${entry.sourceName}. Verify the latest brochure before applying.`,
  };
}

export function toCourseSourceEntry(entry: SourcedCourse): CourseSourceEntry {
  return {
    code: entry.code || "SOURCED",
    title: entry.title,
    department: entry.department || "General Studies",
    level: entry.level || 100,
    semester: entry.semester === 2 ? 2 : 1,
    summary: entry.summary || entry.sourceSnippet || "Sourced online from a public source.",
    notesUrl: entry.notesUrl,
    source: entry.sourceName || "Web",
  };
}

function cutoffForCourse(title: string, department: string): number {
  const text = `${title} ${department}`.toLowerCase();
  if (/(medicine|surgery|mbbs|dentistry|law|pharmacy|nursing)/.test(text)) return 250;
  if (/(computer|engineering|architecture|medicine)/.test(text)) return 230;
  if (/(science|mathematics|physics|chemistry|biology|accounting|banking|finance)/.test(text)) return 200;
  if (/(education|history|philosophy|english)/.test(text)) return 180;
  return 190;
}

function interestsForCourse(title: string, department: string): string[] {
  const text = `${title} ${department}`.toLowerCase();
  const interests: string[] = [];
  if (/(medicine|nursing|pharmacy|dentistry|public health|anatomy|physiology)/.test(text)) interests.push("medicine");
  if (/(engineering|civil|mechanical|electrical|computer engineering)/.test(text)) interests.push("engineering");
  if (/(computer|software|data|information technology|artificial intelligence)/.test(text)) interests.push("tech");
  if (/(mathematics|physics|chemistry|biology|statistics|microbiology|biochemistry)/.test(text)) interests.push("science", "math");
  if (/(law|legal)/.test(text)) interests.push("law");
  if (/(accounting|business|banking|finance|economics|insurance)/.test(text)) interests.push("business");
  if (/(political|sociology|psychology|geography|public administration|social)/.test(text)) interests.push("social");
  if (/(english|history|philosophy|mass communication|media|writing|literature)/.test(text)) interests.push("writing", "arts");
  return [...new Set(interests)];
}

export function toBaseCourse(entry: SourcedCourse): BaseCourse {
  return {
    name: entry.title,
    faculty: entry.department || "General Studies",
    cutoff: cutoffForCourse(entry.title, entry.department),
    combo: ["science", "arts", "commercial"],
    oLevel: "English + Maths + relevant subjects",
    interests: interestsForCourse(entry.title, entry.department),
  };
}

export function mergeUniversities(staticList: University[], sourced: SourcedUniversity[] = []): University[] {
  const sourcedUniversities = sourced.map(toUniversity);
  return uniqueBy([...sourcedUniversities, ...staticList], (u) => u.id.split("-")[0] + ":" + u.name.toLowerCase());
}

export function mergeCourses(base: BaseCourse[], sourced: SourcedCourse[] = []): BaseCourse[] {
  const sourcedCourses = sourced.map(toBaseCourse);
  return uniqueBy([...base, ...sourcedCourses], (c) => c.name.toLowerCase());
}

export function inferShortName(name: string): string {
  const bracket = name.match(/\(([^)]{2,10})\)/);
  if (bracket) return bracket[1].toUpperCase();
  const words = name
    .replace(/^(the|university|federal|state)\s+/gi, "")
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) return words.slice(0, 4).map((w) => w[0]).join("").toUpperCase();
  return name.slice(0, 12).toUpperCase();
}

export type CatalogCandidate = { title: string; url: string; sourceName: string; snippet: string };

const NIGERIAN_STATES = [
  "Lagos", "Ogun", "Oyo", "Osun", "Ekiti", "Ondo", "Kwara", "Kogi", "Niger", "FCT", "Abuja",
  "Enugu", "Anambra", "Imo", "Abia", "Ebonyi", "Rivers", "Delta", "Edo", "Cross River", "Akwa Ibom",
  "Bayelsa", "Borno", "Yobe", "Bauchi", "Gombe", "Adamawa", "Taraba", "Plateau", "Benue",
  "Kaduna", "Kano", "Katsina", "Jigawa", "Kebbi", "Sokoto", "Zamfara", "Nasarawa",
];

function cleanTitle(raw: string): string {
  let t = raw.replace(/\s+/g, " ").trim();
  t = t.split(" - ")[0].split(" | ")[0].split(" – ")[0].trim();
  t = t.replace(/\s*(Official Website|Official Site|Home|Wikipedia)\s*$/i, "").trim();
  return t || raw.slice(0, 80);
}

function detectState(text: string): string {
  for (const st of NIGERIAN_STATES) {
    if (new RegExp(`\\b${st}\\b`, "i").test(text)) return st;
  }
  return "Nigeria";
}

function detectUniType(text: string): "Federal" | "State" | "Private" {
  const t = text.toLowerCase();
  if (t.includes("private")) return "Private";
  if (t.includes("federal")) return "Federal";
  if (t.includes("state university") || t.includes("state")) return "State";
  return "Federal";
}

function extractCode(text: string): string | null {
  const m = text.match(/\b([A-Za-z]{2,4})\s?(\d{3})\b/);
  if (!m) return null;
  return `${m[1].toUpperCase()} ${m[2]}`;
}

function detectDepartment(text: string): string {
  const t = text.toLowerCase();
  if (/(computer|software|data science|information technology|artificial intelligence|\bcsc\b)/.test(t)) return "Computer Science";
  if (/(mat mathematics|\bmaths\b|algebra|calculus)/.test(t)) return "Mathematics";
  if (/(physics)/.test(t)) return "Physics";
  if (/(chemistry|biochemistry)/.test(t)) return "Chemistry";
  if (/(microbiology|biology|botany|zoology|biological)/.test(t)) return "Biological Sciences";
  if (/(nursing|medicine|surgery|anatomy|physiology|public health|dental)/.test(t)) return "Medicine";
  if (/(accounting|finance|banking)/.test(t)) return "Accounting";
  if (/(economics)/.test(t)) return "Economics";
  if (/(law|legal|jurisprudence)/.test(t)) return "Law";
  if (/(engineering|civil|mechanical|electrical)/.test(t)) return "Engineering";
  if (/(english|language|communication|literature)/.test(t)) return "English";
  if (/(statistics|statistical)/.test(t)) return "Statistics";
  if (/(education)/.test(t)) return "Education";
  if (/(political|sociology|psychology|geography|social)/.test(t)) return "Social Sciences";
  if (/(history|philosophy)/.test(t)) return "Arts";
  return "General Studies";
}

export function universityFromCandidate(c: CatalogCandidate, query: string): SourcedUniversity {
  const name = cleanTitle(c.title) || cleanTitle(query) || "Sourced University";
  const combined = `${c.title} ${c.snippet} ${query}`;
  return {
    id: slugify(name),
    name,
    shortName: inferShortName(name),
    type: detectUniType(combined),
    state: detectState(combined),
    sourceName: c.sourceName || "Web",
    sourceUrl: c.url,
    sourceTitle: c.title,
    sourceSnippet: c.snippet || "",
    createdAt: Date.now(),
  };
}

export function courseFromCandidate(c: CatalogCandidate, query: string): SourcedCourse {
  const title = cleanTitle(c.title) || cleanTitle(query) || "Sourced Course";
  const combined = `${c.title} ${c.snippet} ${query}`;
  const codeFromText = extractCode(combined);
  let code = codeFromText || "";
  let level = 100;
  let semester: 1 | 2 = 1;
  if (codeFromText) {
    const digits = codeFromText.replace(/[^0-9]/g, "");
    if (digits.length === 3) {
      const first = Number(digits[0]);
      if (first >= 1 && first <= 4) level = first * 100;
      semester = digits[2] === "2" ? 2 : 1;
    }
  } else {
    const letters = title.replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase() || "GEN";
    code = `${letters} 101`;
    level = 100;
    semester = 1;
  }
  return {
    id: slugify(`${code}-${title}`),
    code,
    title,
    department: detectDepartment(combined),
    level,
    semester,
    summary: (c.snippet || "Sourced online from a public source. Verify with your course outline.").slice(0, 300),
    notesUrl: c.url,
    sourceName: c.sourceName || "Web",
    sourceTitle: c.title,
    sourceSnippet: c.snippet || "",
    createdAt: Date.now(),
  };
}

