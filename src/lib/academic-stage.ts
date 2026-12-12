// Adaptive academic stage — rules-based "auto learn".
// No self-modifying code: deterministic inference from profile, timetable
// dates and recent performance signals. Suggestions require confirmation
// Auto-update is ALWAYS ON (owner rule): stage moves apply automatically; a notice is shown.

import type { TrackId } from "@/lib/track";

export type StudyType = "university" | "jamb" | "waec" | "neco";

export type StageProfile = {
  study_type?: string | null;
  track?: string | null;
  level?: string | null;
  department?: string | null;
  school?: string | null;
  exam_date?: string | null;
  graduation_year?: string | null;
  class_year?: string | null; // e.g. SS3, or JAMB year 2026
  last_confirmed_at?: string | null;
  updated_at?: string | null;
  created_at?: string | null;
};

export type StageSignals = {
  timetableYear?: number | null;
  timetableSessionStart?: string | null; // ISO date
  examDate?: string | null;
  daysActive?: number | null;
  recentScores?: number[]; // 0-100 quiz/quest scores, newest first
  questsDone?: number | null;
  userSelectedTrack?: string | null; // e.g. user taps "JAMB" while still university
};

export type StageSuggestion = {
  currentStage: string; // student-friendly label
  suggestedNext: string | null;
  suggestedTrack: StudyType | null;
  suggestedLevel: string | null;
  signals: string[];
  confidence: "low" | "medium" | "high";
  reason: string; // student-friendly one-liner
  buttonLabel: string | null;
};

const LEVELS = ["100", "200", "300", "400", "500", "600"];

export function stageLabel(profile: StageProfile): string {
  const type = (profile.study_type ?? profile.track ?? "university") as StudyType;
  const level = (profile.level ?? "100").trim();
  const dept = (profile.department ?? "").trim();
  switch (type) {
    case "jamb":
      return `JAMB / UTME candidate${profile.class_year ? ` ${profile.class_year}` : ""}`;
    case "waec":
      return `WAEC candidate${level ? ` · ${level}` : ""}`;
    case "neco":
      return `NECO candidate${level ? ` · ${level}` : ""}`;
    case "university":
    default:
      return dept ? `University · ${dept} · ${level} level` : `University · ${level} level`;
  }
}

function parseLevel(level?: string | null): number | null {
  const n = parseInt(String(level ?? "").replace(/[^0-9]/g, ""), 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function daysSince(dateStr?: string | null, now = new Date()): number | null {
  if (!dateStr) return null;
  const t = new Date(dateStr).getTime();
  if (!Number.isFinite(t)) return null;
  return Math.floor((now.getTime() - t) / 86400000);
}

export function inferAcademicStage(
  profile: StageProfile,
  signals: StageSignals = {},
  now = new Date()
): StageSuggestion {
  const currentStage = stageLabel(profile);
  const type = (profile.study_type ?? profile.track ?? "university") as StudyType;
  const levelNum = parseLevel(profile.level);
  const outSignals: string[] = [];

  const examDate = signals.examDate ?? profile.exam_date ?? null;
  const examDaysAgo = daysSince(examDate, now);
  const sessionDaysAgo = daysSince(signals.timetableSessionStart, now);
  const hasRisingScores = (signals.recentScores ?? []).filter((s) => s >= 80).length >= 3;
  const hasFallingScores = (signals.recentScores ?? []).length >= 3 && (signals.recentScores ?? []).slice(0, 3).every((s) => s < 50);

  // Uni -> JAMB (JAMB after uni): user explicitly picks JAMB while on university.
  if (type === "university" && signals.userSelectedTrack === "jamb") {
    return {
      currentStage,
      suggestedNext: "JAMB / UTME candidate",
      suggestedTrack: "jamb",
      suggestedLevel: profile.level ?? null,
      signals: ["You switched your setup to JAMB while on university."],
      confidence: "high",
      reason: "You chose JAMB — switch to JAMB mode for exam drills and past-question style.",
      buttonLabel: "Switch to JAMB",
    };
  }

  // WAEC/NECO -> JAMB -> University path
  if ((type === "waec" || type === "neco") && examDaysAgo !== null && examDaysAgo > 7) {
    outSignals.push(`${type.toUpperCase()} exam date was ${examDaysAgo} days ago.`);
    return {
      currentStage,
      suggestedNext: "JAMB / UTME candidate",
      suggestedTrack: "jamb",
      suggestedLevel: "100",
      signals: outSignals,
      confidence: "medium",
      reason: "Your WAEC/NECO exam looks finished — ready for JAMB prep?",
      buttonLabel: "Switch to JAMB",
    };
  }

  // JAMB -> University (after JAMB)
  if (type === "jamb") {
    if (examDaysAgo !== null && examDaysAgo > 7) {
      outSignals.push(`JAMB exam date was ${examDaysAgo} days ago.`);
      return {
        currentStage,
        suggestedNext: "University · 100 level",
        suggestedTrack: "university",
        suggestedLevel: "100",
        signals: outSignals,
        confidence: "medium",
        reason: "Did you get into university? Switch to 100 level so Augur plans university work, not exams.",
        buttonLabel: "Switch to 100 level",
      };
    }
    if (signals.timetableYear && profile.class_year && signals.timetableYear > parseInt(String(profile.class_year).replace(/[^0-9]/g, ""), 10)) {
      outSignals.push("Timetable moved to a new year.");
    } else if (signals.timetableYear && !profile.class_year) {
      outSignals.push("Timetable shows a new academic year.");
    }
    if (outSignals.length) {
      return {
        currentStage,
        suggestedNext: "University · 100 level",
        suggestedTrack: "university",
        suggestedLevel: "100",
        signals: outSignals,
        confidence: "low",
        reason: "Your timetable looks new — did you move to university?",
        buttonLabel: "Yes, university",
      };
    }
  }

  // University level progression 100 -> 200 -> 300...
  if (type === "university" && levelNum !== null) {
    const idx = LEVELS.indexOf(String(levelNum));
    const nextLevel = idx >= 0 && idx < LEVELS.length - 1 ? LEVELS[idx + 1] : null;
    let moved = false;
    if (signals.timetableYear && profile.created_at) {
      const createdYear = new Date(profile.created_at).getFullYear();
      if (signals.timetableYear > createdYear) moved = true;
    }
    if (sessionDaysAgo !== null && sessionDaysAgo > 120) {
      moved = true;
      outSignals.push(`A new session started about ${sessionDaysAgo} days ago.`);
    }
    if ((signals.daysActive ?? 0) > 180) {
      moved = true;
      outSignals.push("You have been active for over 6 months at this level.");
    }
    if (hasRisingScores) {
      outSignals.push("Your recent scores are rising — you look ready for the next level.");
    }
    if (moved && nextLevel) {
      return {
        currentStage,
        suggestedNext: `University · ${nextLevel} level`,
        suggestedTrack: "university",
        suggestedLevel: nextLevel,
        signals: outSignals.length ? outSignals : ["A new academic year looks to have started."],
        confidence: sessionDaysAgo !== null && sessionDaysAgo > 120 ? "medium" : "low",
        reason: `Looks like you've moved to ${nextLevel} level — switch so your courses and quests match?`,
        buttonLabel: `Switch to ${nextLevel} level`,
      };
    }
  }

  // No stage move: difficulty adaptation signal
  let reason = "Your stage looks right for now. Keep going!";
  if (hasRisingScores) reason = "Your scores are rising — Augur will point you to harder quests.";
  else if (hasFallingScores) reason = "Scores dipped — Augur will suggest easier warm-ups first.";

  return {
    currentStage,
    suggestedNext: null,
    suggestedTrack: null,
    suggestedLevel: null,
    signals: outSignals,
    confidence: "medium",
    reason,
    buttonLabel: null,
  };
}

/** University level → quiz difficulty scaling (explicit 100→200→300→400→500→600). */
export function levelDifficulty(level?: string | null, scores: number[] = []): "easy" | "standard" | "hard" {
  const n = parseLevel(level);
  const lvl = n ?? 100;
  if (lvl >= 400) return "hard";
  if (lvl >= 300) return "hard";
  if (lvl >= 200) return difficultyHint(scores) === "hard" ? "hard" : "standard";
  return difficultyHint(scores) === "hard" ? "standard" : "easy";
}
export function levelLabel(level?: string | null): string {
  const n = parseLevel(level) ?? 100;
  return `${Math.min(600, Math.max(100, n))}-level`;
}
/** Order questions so easy comes first at 100, hard-heavy at 300/400. */
export function sortQuestionsByLevel<T extends { difficulty?: string }>(qs: T[], level?: string | null): T[] {
  const n = parseLevel(level) ?? 100;
  const rank = (d?: string) => (d === "easy" ? 0 : d === "hard" ? 2 : 1);
  if (n >= 400) return [...qs].sort((a, b) => rank(b.difficulty) - rank(a.difficulty));
  if (n >= 300) return [...qs].sort((a, b) => rank(b.difficulty) - rank(a.difficulty));
  if (n >= 200) return [...qs].sort((a, b) => rank(a.difficulty) - rank(b.difficulty));
  return [...qs].sort((a, b) => rank(a.difficulty) - rank(b.difficulty));
}


/** Course-aware quiz defaulting (v59).
 *  - Both year + course set  -> that year + that course bank.
 *  - Year only                -> that year, generic/university difficulty.
 *  - Course only / neither    -> 100-level (first-year questions). */
export type QuizDefault = {
  level: string; // "100" | "200" | "300" | "400" | "500" | "600"
  departmentId: string | null; // catalogue department id, e.g. "csc"
  departmentLabel: string | null;
  courseCode: string | null;
  isUniversity: boolean;
  hasLevelCourse: boolean;
  hasLevelOnly: boolean;
  isFresh: boolean;
  chip: string;
};

type CatalogueCourseLike = { code: string; title: string; department: string; level: string };
type DeptLike = { id: string; name: string };

function clampLevel(level?: string | null): number {
  const n = parseLevel(level);
  if (n === null) return 100;
  return Math.min(600, Math.max(100, n));
}

export function resolveQuizDefault(
  input: { studyType?: string | null; track?: string | null; level?: string | null; department?: string | null; courses?: string | null },
  courses: CatalogueCourseLike[] = [],
  departments: DeptLike[] = []
): QuizDefault {
  const levelNum = parseLevel(input.level);
  const lvl = clampLevel(input.level);
  const lvlStr = String(lvl);
  const track = String(input.studyType ?? input.track ?? "").trim().toLowerCase();
  const deptRaw = String(input.department ?? "").trim();
  // department may be a catalogue id ("csc") or a display name ("Computer Science").
  let departmentId: string | null = null;
  let departmentLabel: string | null = null;
  if (deptRaw) {
    const byId = departments.find((d) => d.id.toLowerCase() === deptRaw.toLowerCase());
    const byName = departments.find((d) => d.name.toLowerCase() === deptRaw.toLowerCase());
    const hit = byId ?? byName;
    if (hit) { departmentId = hit.id; departmentLabel = hit.name; }
    else { departmentLabel = deptRaw; }
  }
  const isUniversity = track === "university" || !!departmentId || !!deptRaw;
  // Free-text courses (comma-separated, e.g. "CSC 301, MTH 302").
  let courseCode: string | null = null;
  const wanted = String(input.courses ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (wanted.length && courses.length) {
    for (const w of wanted) {
      const hit = courses.find((c) => norm(c.code) === norm(w)) ?? courses.find((c) => w.toLowerCase().includes(c.code.toLowerCase().slice(0, 3)) && norm(c.code).startsWith(norm(w).slice(0, 3)));
      if (hit) { courseCode = hit.code; break; }
    }
  }
  // Fall back to the nearest course in the student's department at/below
  // their level. Never silently assign a 100-level course to a 500/600
  // student (most departments have no 500/600 catalogue courses), and
  // never assign a higher-level course to a lower-level student.
  if (!courseCode && departmentId && courses.length) {
    const inDept = courses.filter((c) => c.department === departmentId);
    const atLevel = inDept.find((c) => c.level === lvlStr) ?? inDept.find((c) => parseLevel(c.level) === lvl);
    const nearestBelow = atLevel ? null : inDept
      .filter((c) => (parseLevel(c.level) ?? 0) <= lvl)
      .sort((a, b) => (parseLevel(b.level) ?? 0) - (parseLevel(a.level) ?? 0))[0];
    courseCode = (atLevel ?? nearestBelow ?? null)?.code ?? null;
  }
  const hasLevel = levelNum !== null;
  const hasLevelCourse = hasLevel && !!departmentId;
  const hasLevelOnly = hasLevel && !departmentId;
  const isFresh = !hasLevel;
  let chip: string;
  if (hasLevelCourse) chip = `${lvlStr}-level · ${departmentLabel} · auto from your profile`;
  else if (hasLevelOnly) chip = `${lvlStr}-level · auto from your profile`;
  else if (departmentLabel) chip = `100-level · first year · ${departmentLabel}`;
  else chip = "100-level · first year";
  return { level: lvlStr, departmentId, departmentLabel, courseCode, isUniversity, hasLevelCourse, hasLevelOnly, isFresh, chip };
}

/** Difficulty hint from recent scores — the "auto learn" for quests. */
export function difficultyHint(scores: number[] = []): "easy" | "standard" | "hard" {
  if (!scores.length) return "standard";
  const avg = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
  if (avg >= 85) return "hard";
  if (avg >= 60) return "standard";
  return "easy";
}

/** Student-friendly stage prompt block for Augur AI. */
export function stagePromptBlock(profile: StageProfile, suggestion?: StageSuggestion): string {
  const type = (profile.study_type ?? profile.track ?? "university") as StudyType;
  const hint = difficultyHint([]);
  const lines: string[] = [
    `Current stage: ${stageLabel(profile)} (study_type=${type}, level=${profile.level ?? "100"}).`,
  ];
  lines.push(
    type === "university"
      ? "Teach as a university tutor: courses, CGPA, assignments, library notes. Keep exam-board drills in Professor Augur unless asked."
      : `Teach as an exam coach for ${type.toUpperCase()}: past-question patterns, timed drills, marking schemes. Keep a 3-point checklist finish.`
  );
  if (suggestion?.suggestedNext) {
    lines.push(`Your student may be ready to move to: ${suggestion.suggestedNext}. Reason: ${suggestion.reason} Ask before switching their setup.`);
  }
  if (hint) lines.push(`Difficulty to aim for right now: ${hint}.`);
  return lines.join(" ");
}

/** Dismiss/snooze helpers (client + server both accept the ISO date). */
export function isSnoozed(dismissedUntil?: string | null, now = new Date()): boolean {
  if (!dismissedUntil) return false;
  const t = new Date(dismissedUntil).getTime();
  return Number.isFinite(t) && now.getTime() < t;
}

export function snoozeUntil(days = 30, now = new Date()): string {
  return new Date(now.getTime() + days * 86400000).toISOString();
}

/** Timetable lookup — mirrors academic_timetables seeds. */
export type TimetableRow = {
  body: string; institution: string; session_label: string;
  start_date?: string | null; end_date?: string | null;
  exam_start?: string | null; exam_end?: string | null;
  source_url?: string | null; published_note?: string | null;
};

export const TIMETABLE_SEEDS: TimetableRow[] = [
  { body: "waec", institution: "WAEC SSCE School Candidates", session_label: "2026", exam_start: "2026-04-21", exam_end: "2026-06-19", source_url: "https://www.waecnigeria.org/sites/default/files/2026-03/FINAL%20TIMETABLE%20WASSCE%20(SC)%202026%20-%20NIGERIA.pdf", published_note: "Official final timetable 2026." },
  { body: "neco", institution: "NECO SSCE Internal", session_label: "2026", exam_start: "2026-06-15", exam_end: "2026-07-23", source_url: "https://neco.gov.ng/2026%20SSCE%20INTERNAL%20TIMETABLE-2.pdf", published_note: "Official SSCE internal timetable 2026." },
  { body: "neco", institution: "NECO SSCE External", session_label: "2026", exam_start: "2026-11-04", exam_end: "2026-11-21", source_url: "https://neco.gov.ng/2026%20SSCE%20EXTERNAL%20TIMETABLE.pdf", published_note: "Official SSCE external timetable 2026." },
  { body: "jamb", institution: "JAMB UTME", session_label: "2026", exam_start: "2026-04-16", exam_end: "2026-04-25", source_url: "https://www.jamb.gov.ng/Bulletin/2026/JAMBULLETIN_26-01-2026.pdf", published_note: "Official JAMB bulletin 2026. Mock 28 Mar 2026." },
  { body: "university", institution: "LASU", session_label: "2025/2026", start_date: "2025-09-15", end_date: "2026-06-05", exam_start: "2026-01-12", exam_end: "2026-06-26", source_url: "https://lasu.edu.ng/home/news/read.php?id=576", published_note: "LASU calendar 2025/26 (extended): exams 1-26 Jun 2026, break 27 Jul-23 Oct 2026, new session 26 Oct 2026." },
];

export function findTimetable(body: string, institution?: string | null, year?: string | null): TimetableRow | null {
  const b = body.toLowerCase();
  let rows = TIMETABLE_SEEDS.filter((r) => r.body === b);
  if (!rows.length) return null;
  if (institution) { const hit = rows.find((r) => r.institution.toLowerCase() === institution.toLowerCase()); if (hit) return hit; }
  if (year) { const hit = rows.find((r) => r.session_label.includes(year)); if (hit) return hit; }
  return rows[0];
}

export function daysLeft(dateStr?: string | null, now = new Date()): number | null {
  if (!dateStr) return null;
  const t = new Date(dateStr).getTime();
  if (!Number.isFinite(t)) return null;
  return Math.ceil((t - now.getTime()) / 86400000);
}

export function examTimelineChip(row?: TimetableRow | null, now = new Date()): string {
  if (!row) return "Exam date not officially published yet — Augur can look it up online for you.";
  const start = row.exam_start ?? row.start_date;
  if (!start) return `${row.institution} ${row.session_label}: ${row.published_note ?? "date not officially published yet"}`;
  const d = daysLeft(start, now);
  const dEnd = row.exam_end ?? row.end_date;
  const range = dEnd ? `${start} to ${dEnd}` : `starts ${start}`;
  if (d === null) return `${row.institution} ${row.session_label}: ${range}`;
  if (d < 0) return `${row.institution} ${row.session_label}: ${range} (started ${-d} days ago)`;
  if (d === 0) return `${row.institution} ${row.session_label}: starts today, ${range}`;
  return `${row.institution} ${row.session_label}: starts in ${d} days (${range})`;
}

export function timetablePromptBlock(row?: TimetableRow | null): string {
  if (!row) return "Exam timetable for this student is not officially published yet. Offer to look it up online and save it with its source.";
  return `Academic timetable: ${row.institution} ${row.session_label}. ${examTimelineChip(row)} Source: ${row.source_url ?? "not published yet"}.`;
}
