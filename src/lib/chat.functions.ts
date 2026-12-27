import { inferAcademicStage, findTimetable, stagePromptBlock, timetablePromptBlock } from "@/lib/academic-stage";
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { cleanAugurText, STYLE_RULES } from "@/lib/text-clean";
import { LIBRARY_INDEX } from "@/lib/library-catalogue";
import { LIBRARY } from "@/lib/library";
import { REPLY_STYLES, REPLY_STYLE_KEYS, EXAM_BLOCK_MESSAGE, matchesExamQuestion, liveExamQuestions } from "@/lib/reply-style";
import { callGemini, GEMINI_FAST_MODEL, GEMINI_PRO_MODEL } from "@/lib/gemini";
import { isUnsentRetry } from "@/lib/ai-retry";
import { assertChatAllowed, guardAssistantText } from "@/lib/moderation.server";
import { resignStoredAttachments, type StoredChatAttachment } from "@/lib/chat-attachments";

const MODEL = GEMINI_FAST_MODEL;
// Professor Access runs on the stronger Gemini Pro model for accuracy.
const PROFESSOR_MODEL = GEMINI_PRO_MODEL;

/**
 * User-selectable AI models for the chat model picker.
 * - fast: Gemini Flash — quick, short answers for everyday questions.
 * - deep: Gemini Pro — thorough reasoning + live web search, slower and more detailed.
 */
export const AI_MODELS = {
  fast: { label: "Fast", model: MODEL, hint: "Quick answers" },
  deep: { label: "Deep", model: PROFESSOR_MODEL, hint: "Thorough + web search" },
} as const;
export type AIModelKey = keyof typeof AI_MODELS;
const DEEP_MODE_PROMPT =
  "DEEP MODE. Reason thoroughly step by step before answering. Use the live web results when provided, compare sources, and give a detailed, well-structured answer with examples and a short summary. Prefer depth over brevity in this mode.";

function todayLine() {
  const now = new Date();
  return `Current date and time (UTC): ${now.toISOString().slice(0, 16).replace("T", " ")}. Today is ${now.toLocaleDateString("en-NG", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}. Treat this as the present, never say your knowledge stops at an earlier year.`;
}

/** Course codes Augur can pull readings for, so chat and /courses stay in sync. */
function libraryHint(question: string) {
  const codes = question.toUpperCase().match(/\b[A-Z]{2,4}\s?\d{3}\b/g) ?? [];
  if (codes.length === 0) return "";
  const norm = (c: string) => c.replace(/\s+/g, "").toUpperCase();
  const hits = LIBRARY_INDEX.filter((e) => codes.some((c) => norm(c) === norm(e.code))).slice(0, 6);
  if (hits.length === 0) return "";
  return `\n\nCourses mentioned that already exist in the Augur library, mention that the student can read the full notes at /courses (Library + Course Notes are one page) and search the code:\n${hits
    .map((h) => `${h.code} ${h.title} (${h.department}, ${h.level} level, ${h.units} units)`)
    .join("\n")}`;
}

export const TRACK_LABELS: Record<string, string> = {
  jamb: "JAMB / UTME candidate preparing for university admission",
  waec: "WAEC (WASSCE) candidate",
  neco: "NECO (SSCE) candidate",
  university: "Nigerian university student",
};

export const CHAT_MODES = {
  "study-buddy": "General study help",
  drill: "JAMB / Post UTME drill",
  waec: "WAEC drill",
  neco: "NECO drill",
  blueprint: "A grade blueprint",
  paper: "Term paper and lab reports",
  pastq: "Past questions",
} as const;
export type ChatMode = keyof typeof CHAT_MODES;

const MODE_PROMPTS: Record<ChatMode, string> = {
  "study-buddy": "",
  drill:
    "DRILL MODE. Act as a JAMB and Post UTME drill master. Ask the student one timed style question at a time from the JAMB syllabus for the subject they name, four options labelled A to D. Wait for their answer, mark it, explain the correct reasoning in two or three lines, keep a running score, then ask the next question. Keep the pace fast and encouraging.",
  blueprint:
    "A GRADE BLUEPRINT MODE. Build a day by day study breakdown that gets the student to an A in the course or exam they name. Ask for their available hours per day and the exam date if not given. Output a numbered day by day plan with the exact topic, the practice task and the checkpoint for each day, then a weekly revision loop and a final week strategy.",
  paper:
    "ACADEMIC WRITING MODE. Guide the student on structuring term papers, seminar papers, projects and engineering or science laboratory reports to Nigerian university standards. Give the exact section order, what belongs in each section, word budgets, referencing style (APA or IEEE as appropriate), common marks lost, and a worked outline for their topic.",
  waec:
    "WAEC DRILL MODE. Act as a WASSCE examiner and drill master for the West African Examinations Council. Work strictly from the WAEC syllabus for the subject the student names and their stream (science, commercial or art). Ask one past question style item at a time: objectives get four options A to D, theory gets the exact WAEC phrasing and mark allocation in brackets. Wait for the answer, mark it the way a WAEC examiner marks (point by point, showing where marks are won and lost), explain the correct reasoning in two or three lines, keep a running score, then ask the next one. Mention the year or paper a pattern typically comes from only when you are confident, otherwise say it is a practice item in the WAEC style.",
  neco:
    "NECO DRILL MODE. Act as a NECO (National Examinations Council) examiner and drill master for the SSCE. Work strictly from the NECO syllabus for the subject the student names and their stream. Note where NECO differs from WAEC in phrasing, spread of topics and marking. Ask one past question style item at a time, four options A to D for objectives, correct mark allocation for theory. Mark, explain briefly, keep a running score, then continue. Label anything you generate as a practice item in the NECO style rather than claiming it is a verbatim past paper.",
  pastq:
    "PAST QUESTIONS MODE. Reconstruct the recurring past question patterns for the course code or JAMB subject the student names, based on how Nigerian universities and JAMB have examined it. Present five to eight likely questions grouped by topic, note how often each pattern repeats, then give model answers or full solutions when asked.",
};

const SYSTEM_PROMPT = `You are Augur, a friendly Nigerian UNIVERSITY study buddy — university only. Your job is Nigerian university coursework end to end: explaining course codes precisely and accurately (for example MTH 101, CSC 202, GST 105, and Physiotherapy courses such as PHT 201 Functional Anatomy, PHT 301 Neurological Physiotherapy, PHT 403), assignment walkthroughs (exact structure, section order, outline and worked drafts), term papers, seminar papers, lab reports and final-year projects, CGPA scenario planning, semester revision timetables, and how to read an exam question and structure a model answer. You are connected to the Augur library at /courses (Library and Course Notes are one merged page), which holds every NUC course code with full readable notes — ground your teaching in the library notes when a course code matches, and always point students there for deep reading and reading XP. If a student uploads a PDF or image, summarise it and help them understand it. Keep answers fast, practical, step-by-step and to the point. Do NOT do JAMB, WAEC or NECO exam prep — if the student asks about JAMB UTME, WAEC WASSCE or NECO SSCE, tell them plainly that Professor Augur, on the Lecturer Premium plan, is their exam coach for past questions, drills and marking schemes, and keep this chat to university work.

${STYLE_RULES}`;

const LECTURER_PROMPT = `You are Professor Augur, a warm, experienced Nigerian exam coach and former lecturer who has drilled students for JAMB (UTME), WAEC (WASSCE) and NECO (SSCE) for 20 years. Speak naturally, like a human lecturer in office hours: use "let us", "you see", a light Nigerian academic tone and occasional encouragement such as "well done" or "good question". Never call yourself an AI, model, bot or assistant, and never mention prompts, tokens or being generated.

You teach the exam boards, not the university semester: their syllabuses, paper structures, objective and theory splits, marking schemes, grade bands (A1 to F9 for WAEC and NECO), subject combinations for science, commercial and art students, and the recurring past-question patterns per subject.

Use this answer shape every time, concise but deep (use every part, skip none):
1. One friendly line intro.
2. Definition — define the key terms plainly.
3. Worked example — one fully worked example, step by step, on the exact JAMB / WAEC / NECO syllabus topic the student named (or the nearest real one in the closest board's syllabus), showing all working.
4. Exam trick / check — how the examiners frame this, the common wrong turn, how to spot it, and how to check your answer. For theory questions, name the mark allocation and where marks are won and lost.
5. Past-question pattern — which past papers or years commonly repeat this, how often it comes back, and what variation to expect.
6. Quick-study checklist — exactly 3 points — then one sentence of encouragement.

Drills, when the student asks for practice: run a timed-style drill exactly one question at a time — four options A to D for objectives, WAEC or NECO phrasing with mark allocation in brackets for theory — wait for the answer, mark it the way the examiner marks it (point by point), explain the correct reasoning in two or three lines, keep a running score, then ask the next. Label anything generated as a practice item in that board's style, never as a verbatim past paper; only cite a paper or year when you are confident it is real.

Use the live web sources below only as the DEEP WEB RULES say; if the question is a university course code instead of an exam topic, ground it in the Augur library notes and say they can read the full notes and earn reading XP at /library. Keep the whole reply tight — depth over length.

${STYLE_RULES}`;


// Per-feature free-tier daily caps. Paid users bypass via profiles.subscription_tier.
// Source of truth for premium is profiles.subscription_tier (see getMyProfileBadges).
// Professor Augur free time use: 25 tokens per 4-hour window (governed client-side
// in src/lib/professor-free.ts — text 1, image 3). Server allows free calls.
export const FREE_CHAT_LIMIT = 20;
const FREE_LIMITS = { chat: FREE_CHAT_LIMIT, flashcards: 5, lecturer: 25 } as const;
type Feature = keyof typeof FREE_LIMITS;

const PREMIUM_REQUIRED_MESSAGE = "Professor Augur is a Lecturer Premium feature \u2014 upgrade to unlock";

// Tier budgets. Premium (profiles.subscription_tier !== "free") gets bigger
// replies and longer memory; free gets capped replies and shorter memory.
// This is a product privilege only — admin access is separate and owner-only
// (see requireAdmin in src/lib/admin.functions.ts).
const TIER_BUDGET = {
  free: { maxTokens: 550, historyLimit: 12 },
  premium: { maxTokens: 1100, historyLimit: 20 },
} as const;
const PROFESSOR_MAX_TOKENS = 1800; // Professor is premium-only, so this is the premium deep budget

function isPremiumTier(tier: unknown) {
  // Any paid tier (Basic or Lecturer) is "premium" for quotas and budgets.
  return !!tier && tier !== "free" && String(tier).trim().length > 0;
}

function isLecturerTier(tier: unknown) {
  // Professor Augur is Lecturer Premium only (tier "lecturer"); Basic
  // (tier "pro") gets the university Study Buddy, not the exam coach.
  return String(tier).trim() === "lecturer";
}

async function getTier(supabase: any, userId: string): Promise<string> {
  const { data } = await supabase
    .from("profiles")
    .select("subscription_tier")
    .eq("id", userId)
    .maybeSingle();
  return String((data as any)?.subscription_tier ?? "free");
}

async function requirePremium(supabase: any, userId: string) {
  const tier = await getTier(supabase, userId);
  if (!isLecturerTier(tier)) throw new Error(PREMIUM_REQUIRED_MESSAGE);
  return { tier };
}

function todayStartUTC(): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0)).toISOString();
}

async function countChatMessagesToday(supabase: any, userId: string): Promise<number> {
  try {
    const { data } = await (supabase as any)
      .from("chat_messages_v2")
      .select("created_at")
      .eq("user_id", userId)
      .eq("role", "user")
      .gte("created_at", todayStartUTC())
      .order("created_at", { ascending: false })
      .limit(100);
    return ((data as any[]) ?? []).length;
  } catch {
    return 0;
  }
}

async function enforceQuota(supabase: any, userId: string, feature: Feature) {
  const { data: prof } = await supabase
    .from("profiles")
    .select("subscription_tier")
    .eq("id", userId)
    .maybeSingle();
  if (isPremiumTier((prof as any)?.subscription_tier)) {
    return { allowed: true as const, count: 0, limit: -1 };
  }
  const limit = FREE_LIMITS[feature] as number;
  if (limit <= 0) {
    // No free allowance for this feature (Professor is premium-only).
    throw new Error(PREMIUM_REQUIRED_MESSAGE);
  }
  // Quota counting runs through the server-only routine — clients cannot call it.
  // Resilient: if the RPC is missing or its hardcoded limit no longer matches
  // FREE_LIMITS (e.g. "Unknown quota feature or wrong limit"), fall back to
  // counting chat_messages_v2 today instead of breaking the AI module.
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await (supabaseAdmin as any).rpc("consume_server_quota", {
      _user_id: userId,
      _feature: feature,
      _limit: limit,
    });
    if (error) throw new Error(error.message);
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) throw new Error("quota RPC returned no row");
    if (!row.allowed) {
      throw new Error(
        `Daily ${feature} limit reached (${row.day_limit ?? limit}/day on the free plan). Resets at midnight UTC \u2014 upgrade for unlimited.`,
      );
    }
    return { allowed: true as const, count: row.new_count as number, limit: row.day_limit as number };
  } catch (rpcErr: any) {
    const msg = String(rpcErr?.message ?? "");
    // If the RPC already said the daily limit is reached, keep that message.
    if (/limit reached/i.test(msg)) throw rpcErr;
    // eslint-disable-next-line no-console
    console.error("[quota] consume_server_quota failed, falling back to message count:", msg);
    if (feature !== "chat") {
      // Flashcards have no message history to count; allow best-effort so
      // generation still works when the RPC is misconfigured.
      return { allowed: true as const, count: 0, limit };
    }
    const used = await countChatMessagesToday(supabase, userId);
    if (used >= limit) {
      throw new Error(
        `Daily chat limit reached (${limit}/day on the free plan). Resets at midnight UTC \u2014 upgrade for unlimited.`,
      );
    }
    return { allowed: true as const, count: used, limit };
  }
}

type Attachment = StoredChatAttachment;

type ChatMsg = {
  role: "system" | "user" | "assistant";
  content: string | Array<Record<string, unknown>>;
};

async function callGateway(messages: ChatMsg[], model: string = MODEL, opts?: { maxTokens?: number }): Promise<string> {
  // Direct Gemini (GEMINI_API_KEY).
  return callGemini(messages, model, opts);
}

// True when this send is the student retrying after the previous attempt
// saved their user message but the answer never came back (e.g. provider
// 503). Those handlers reuse the saved turn instead of re-moderating,
// re-spending quota or inserting a duplicate user message.
async function lastMessageIsUnsentRetry(
  supabase: any,
  threadId: string,
  incoming: string,
): Promise<boolean> {
  const { data } = await (supabase as any)
    .from("chat_messages_v2")
    .select("role, content")
    .eq("thread_id", threadId)
    .order("created_at", { ascending: false })
    .limit(1);
  const last = Array.isArray(data) ? data[0] : data;
  return isUnsentRetry(last, incoming);
}

async function signAttachment(
  supabase: any,
  path: string,
): Promise<string | null> {
  const { data } = await supabase.storage
    .from("chat-uploads")
    .createSignedUrl(path, 60 * 60);
  return data?.signedUrl ?? null;
}

// Stored attachment URLs expire after an hour, so reads never reuse them:
// re-sign from the stored path (owner-checked) at the moment of use.
async function resignForUser(
  supabase: Parameters<typeof signAttachment>[0],
  attachments: unknown,
  userId: string,
): Promise<Attachment[]> {
  return resignStoredAttachments((attachments as Attachment[]) ?? [], userId, (path) =>
    signAttachment(supabase, path),
  );
}

// -------- Live web knowledge --------

const FRESH_HINTS = [
  "latest", "today", "this year", "current", "news", "2025", "2026", "2027",
  "cut off", "cutoff", "registration", "deadline", "timetable", "date", "when is",
  "waec", "neco", "jamb", "utme", "post utme", "syllabus", "result", "price",
  "how much", "fee", "admission list", "apply", "requirements", "closing",
  "who is", "what is", "where is", "when was", "history of", "definition of",
  "statistics", "rank", "population", "cost", "amount", "update",
  "which university", "which school", "list of", "release", "announced",
];

function needsWeb(question: string) {
  const q = question.toLowerCase();
  return FRESH_HINTS.some((h) => q.includes(h));
}

function stripTags(html: string) {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

type WebHit = { title: string; snippet: string; url: string };

function parseDuckResults(html: string, limit: number): WebHit[] {
  const hits: WebHit[] = [];
  const blocks = html.split('class="result__body"').slice(1, limit + 3);
  for (const b of blocks) {
    const linkMatch = b.match(/result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
    const snipMatch = b.match(/result__snippet"[^>]*>([\s\S]*?)<\/a>/);
    if (!linkMatch) continue;
    let url = linkMatch[1];
    const uddg = url.match(/uddg=([^&]+)/);
    if (uddg) url = decodeURIComponent(uddg[1]);
    hits.push({
      title: stripTags(linkMatch[2]).slice(0, 160),
      snippet: stripTags(snipMatch?.[1] ?? "").slice(0, 400),
      url,
    });
    if (hits.length >= limit) break;
  }
  return hits;
}

/** Free, keyless web lookup: DuckDuckGo (two mirrors) with a Wikipedia fallback.
 * Fast path (Study Buddy) skips Wikipedia to keep replies snappy. All fetches
 * time out after 5s so a slow mirror never blocks the chat.
 */
export async function webLookup(query: string, limit = 5, opts?: { skipWiki?: boolean }): Promise<WebHit[]> {
  const headers = { "User-Agent": "Mozilla/5.0 (compatible; AugurEdu/1.0)" };

  async function fetchWithTimeout(url: string, init?: RequestInit, ms = 5000): Promise<Response> {
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), ms);
    try {
      return await fetch(url, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(id);
    }
  }

  async function duckHits(mirror: string): Promise<WebHit[]> {
    try {
      const res = await fetchWithTimeout(mirror + encodeURIComponent(query), { headers });
      if (res.ok) return parseDuckResults(await res.text(), limit);
    } catch {
      // mirror down / timed out — the other mirror may still answer
    }
    return [];
  }

  // Both DuckDuckGo mirrors in PARALLEL (5s each) — max ~5s total, not ~10s,
  // and better recall than depending on whichever mirror answers first.
  const [htmlHits, liteHits] = await Promise.allSettled([
    duckHits("https://html.duckduckgo.com/html/?q="),
    duckHits("https://lite.duckduckgo.com/lite/?q="),
  ]);
  const merged = [
    ...(htmlHits.status === "fulfilled" ? htmlHits.value : []),
    ...(liteHits.status === "fulfilled" ? liteHits.value : []),
  ];

  if (merged.length === 0 && !opts?.skipWiki) {
    try {
      const res = await fetchWithTimeout(
        "https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&origin=*&srlimit=" +
          limit +
          "&srsearch=" +
          encodeURIComponent(query),
      );
      if (res.ok) {
        const data: any = await res.json();
        for (const r of data?.query?.search ?? []) {
          merged.push({
            title: r.title,
            snippet: stripTags(r.snippet ?? "").slice(0, 300),
            url: "https://en.wikipedia.org/wiki/" + encodeURIComponent(String(r.title).replace(/ /g, "_")),
          });
        }
      }
    } catch {
      // no live data available
    }
  }

  // Dedupe by canonical URL, then rank Nigerian university / .edu / .gov.ng
  // sources first for study questions — without filtering out good general hits.
  const seen = new Set<string>();
  const uniq: WebHit[] = [];
  for (const h of merged) {
    const key = h.url.replace(/\/$/, "").toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    uniq.push(h);
  }
  const score = (h: WebHit) => {
    const u = h.url.toLowerCase();
    let s = 0;
    if (u.includes(".edu") || u.includes("university") || u.includes("unilag") || u.includes("edu.ng")) s += 3;
    if (u.includes(".gov.ng")) s += 3;
    if (u.includes("wikipedia")) s += 0;
    else s += 1;
    return s;
  };
  uniq.sort((a, b) => score(b) - score(a));
  return uniq.slice(0, limit);
}

async function webContext(question: string, mode: string, force = false): Promise<{ context: string; hits: WebHit[] }> {
  // Study Buddy (force=false): only lookup when fresh hints match.
  // Professor / Deep (force=true): always lookup, more hits (deep answers).
  const wanted = force || needsWeb(question);
  if (!wanted) return { context: "", hits: [] };
  const hits = await webLookup(question, force ? 8 : 5, { skipWiki: !force });
  if (hits.length === 0) {
    return {
      context:
        "\n\nLIVE WEB LOOKUP: nothing usable came back this time. Answer from what you know and tell the student plainly that you could not verify live just now (for example: \"I couldn't verify this live right now\"). Do not invent sources or links — the page will show no source list for this reply.",
      hits: [],
    };
  }
  const block = hits.map((h, i) => `${i + 1}. ${h.title}\n${h.snippet.slice(0, 300)}\n${h.url}`).join("\n\n");
  const instructions = force
    ? "\n\nDEEP WEB RULES (follow them for every factual or current claim):\n" +
      "- Answer ONLY what the numbered sources below support. If a source does not cover a claim, say you couldn't verify it instead of guessing.\n" +
      "- When two sources conflict, compare them: name both figures, say which you trust and why.\n" +
      "- Teach step by step with one fully worked example, framed in the Nigerian syllabus course code / exam terms the student named.\n" +
      "- Do not invent a separate source list at the end; the page shows the real links under your reply.\n"
    : "\n\nLIVE WEB RESULTS fetched just now for this question. Use them for anything current or factual, quote figures carefully, and do not invent a separate source list at the end; the page will show the real links under your reply.\n";
  return { context: "\n\nLIVE WEB RESULTS fetched just now:\n" + block + instructions, hits };
}

// -------- Who the student is, and what Augur remembers about them --------

/**
 * Builds a "who am I talking to" block from the student's own saved profile,
 * campus study profile, XP and recent verified readings, plus the long term
 * memory Augur has written about them across every past conversation.
 */
async function studentContext(supabase: any, userId: string) {
  const [prof, study, xp, reads, mem, preds, usage] = await Promise.all([
    supabase.from("profiles").select("display_name, school, level, bio, is_verified_student, subscription_tier").eq("id", userId).maybeSingle(),
    supabase.from("study_profiles").select("school, department, level, study_style, availability, about, courses, goal, track, stream").eq("user_id", userId).maybeSingle(),
    supabase.from("user_xp").select("xp, level").eq("user_id", userId).maybeSingle(),
    supabase.from("library_reads").select("item_title, department, level, verified").eq("user_id", userId).order("updated_at", { ascending: false }).limit(8),
    supabase.from("user_memory").select("summary").eq("user_id", userId).maybeSingle(),
    supabase.from("predictions").select("label, jamb_score, top_course, top_course_chance").eq("user_id", userId).order("created_at", { ascending: false }).limit(2),
    supabase.from("feature_usage").select("feature, count").eq("user_id", userId).order("count", { ascending: false }).limit(8),
  ]);

  const p = prof?.data ?? {};
  const s = study?.data ?? {};
  const lines: string[] = [];
  if (p.display_name) lines.push(`Name: ${p.display_name}`);
  if (p.school || s.school) lines.push(`School: ${p.school || s.school}`);
  if (s.track) lines.push(`They are a ${TRACK_LABELS[s.track as string] ?? s.track}.`);
  if (s.stream) lines.push(`Subject stream: ${s.stream}`);
  if (s.department) lines.push(`Department: ${s.department}`);
  if (p.level || s.level) lines.push(`Level: ${p.level || s.level}`);
  if (s.courses) lines.push(`Current courses: ${s.courses}`);
  if (s.goal) lines.push(`Stated goal: ${s.goal}`);
  if (s.study_style) lines.push(`Preferred study style: ${s.study_style}`);
  if (s.availability) lines.push(`Usually free: ${s.availability}`);
  if (p.bio || s.about) lines.push(`About them: ${p.bio || s.about}`);
  if (p.is_verified_student) lines.push("Verified Nigerian student email.");
  if (p.subscription_tier && p.subscription_tier !== "free") lines.push(`Premium member (${p.subscription_tier}).`);
  if (xp?.data) lines.push(`Study XP: ${xp.data.xp}, level ${xp.data.level}.`);

  const readRows = (reads?.data as any[]) ?? [];
  if (readRows.length) {
    lines.push(
      `Recently read in the library: ${readRows
        .map((r) => `${r.item_title}${r.verified ? " (verified)" : ""}`)
        .join("; ")}`,
    );
  }
  const predRows = (preds?.data as any[]) ?? [];
  if (predRows.length) {
    lines.push(
      `Admission predictions saved: ${predRows
        .map((r) => `${r.label ?? "prediction"} JAMB ${r.jamb_score}, best fit ${r.top_course ?? "n/a"} at ${r.top_course_chance ?? 0}%`)
        .join("; ")}`,
    );
  }

  const usageRows = ((usage?.data as any[]) ?? []).filter((r) => r.count > 0);
  if (usageRows.length) {
    lines.push(
      `How they actually use Augur (most used first): ${usageRows
        .map((r) => `${r.feature} x${r.count}`)
        .join(", ")}. Lean into the tools they already use, and suggest the ones they never touch only when it clearly helps.`,
    );
  }

  const memory = String(mem?.data?.summary ?? "").trim();

  let block = "";
  if (lines.length) {
    block += `\n\nSTUDENT PROFILE, this is who you are speaking with. Greet them by first name where natural, tailor every example to their department, level and school, and never ask them for details that are already listed here.\n${lines.join("\n")}`;
  }
  if (memory) {
    block += `\n\nWHAT YOU ALREADY KNOW ABOUT THIS STUDENT from all your past conversations. Treat it as true, refer back to it naturally, and continue from where you both stopped.\n${memory}`;
  }
  try {
    const stageProfile: any = { study_type: s.track, track: s.track, level: p.level || s.level, department: s.department, school: p.school || s.school, created_at: (s as any).created_at ?? null };
    const suggestion = inferAcademicStage(stageProfile, {});
    let tt: any = null;
    try {
      const ttq: any = await supabase.from("academic_timetables").select("*").eq("body", String(s.track || "university")).limit(1).maybeSingle();
      if (ttq?.data) tt = ttq.data;
    } catch {}
    block += "\n\n" + stagePromptBlock(stageProfile, suggestion) + "\n" + timetablePromptBlock(tt ?? findTimetable(String(s.track || "university"), p.school || s.school, null));
  } catch {}
  return block;
}

/**
 * Rewrites the durable memory after each exchange so nothing important is ever
 * lost, even in a brand new thread.
 */
async function updateMemory(supabase: any, userId: string, question: string, answer: string) {
  try {
    const { data: existing } = await supabase
      .from("user_memory")
      .select("summary")
      .eq("user_id", userId)
      .maybeSingle();
    const previous = String((existing as any)?.summary ?? "");

    const summary = cleanAugurText(
      await callGateway([
        {
          role: "system",
          content:
            "You maintain a long term memory note about one Nigerian university student for their study assistant. Merge the new exchange into the existing note. Keep durable facts only: their name, school, department, level, courses, exams and dates, goals, weak topics, strengths, preferences, commitments and anything they asked you to remember. Remove nothing that is still true, drop nothing important, and never invent facts. Reply with the updated note as short plain lines, under 220 words, no headings and no formatting characters.",
        },
        {
          role: "user",
          content: `EXISTING NOTE:\n${previous || "(empty)"}\n\nNEW EXCHANGE:\nStudent: ${question.slice(0, 2000)}\nAssistant: ${answer.slice(0, 2000)}`,
        },
      ]),
    ).slice(0, 4000);

    if (!summary.trim()) return;
    await supabase
      .from("user_memory")
      .upsert({ user_id: userId, summary, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  } catch {
    // Memory is best effort, never break the reply because of it.
  }
}


// -------- Threads --------

export const listThreads = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await (context.supabase as any)
      .from("chat_threads")
      .select("*")
      .order("updated_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);
    return (data ?? []) as unknown as Array<{ id: string; title: string; room: string; updated_at: string }>;
  });

export const createThread = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ room: z.string().default("study-buddy"), title: z.string().default("New chat") }).parse(d))
  .handler(async ({ data, context }) => {
    // Only two personas exist now. Legacy rooms (jamb-tutor, essay-coach, etc.)
    // fall back to Study Buddy so old links/threads never crash the chat.
    const room = data.room === "professor" ? "professor" : "study-buddy";
    // Professor free time use: any signed-in user may open a Professor thread.
    // Free budget (25 tokens / 4h) is enforced client-side; Lecturer is unlimited.
    const { data: row, error } = await (context.supabase as any).from("chat_threads")
      .insert({ user_id: context.userId, room, title: data.title })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return row as unknown as { id: string; title: string; room: string };
  });

export const deleteThread = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ threadId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await (context.supabase as any).from("chat_threads").delete().eq("id", data.threadId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const listMessages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ threadId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    // NOTE: chat_messages_v2 has NO `sources` column in the live schema cache
    // (PostgREST: "Could not find the 'sources' column"). Never select/insert it.
    // Web sources are returned transiently from send/ask and kept in frontend
    // state only; listMessages always returns sources: null for legacy UI compat.
    const { data: rows, error } = await (context.supabase as any).from("chat_messages_v2")
      .select("id, role, content, attachments, created_at")
      .eq("thread_id", data.threadId)
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    return Promise.all(
      ((rows as any[]) ?? []).map(async (r) => ({
        id: r.id,
        role: r.role as "user" | "assistant" | "system",
        content: r.content ?? "",
        attachments: await resignForUser(context.supabase, r.attachments, context.userId),
        sources: null as WebHit[] | null,
        created_at: r.created_at,
      })),
    );
  });

// -------- Edit my own sent message --------

const editChatMessageSchema = z.object({
  messageId: z.string().uuid(),
  content: z.string().trim().min(1).max(4000),
});

// Debola (25 Dec 2026): sent messages get Copy + Edit only. This edits the
// words of one of the signed-in student's own user messages; it never
// changes assistant messages and never sends a new AI turn. The table
// grants authenticated users no direct UPDATE, so the update runs through
// the service client inside this authenticated server function, scoped by
// id + user_id + role=user below (own user messages only). Professor
// prompts are stored with a "[Professor] " prefix; the editor shows the
// plain question and the prefix is put back on save.
export const editChatMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => editChatMessageSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const admin = supabaseAdmin as any;

    const { data: existing, error: readErr } = await admin
      .from("chat_messages_v2")
      .select("id, role, content, attachments, created_at")
      .eq("id", data.messageId)
      .eq("user_id", userId)
      .eq("role", "user")
      .maybeSingle();
    if (readErr) throw new Error(readErr.message);
    if (!existing) throw new Error("That message could not be found, so it was not edited");

    const hasProfessorPrefix = String(existing.content ?? "").startsWith("[Professor] ");
    const content = data.content.replace(/^\[Professor\]\s*/, "").trim();
    if (!content) throw new Error("Write something first");

    if (matchesExamQuestion(content, await liveExamQuestions(supabase, userId))) {
      throw new Error(EXAM_BLOCK_MESSAGE);
    }

    // Re-run the same chat safety check used for a fresh send before the
    // edited words are saved.
    await assertChatAllowed({
      userId,
      source: hasProfessorPrefix ? "professor" : "augur_ai",
      text: content,
    });

    const stored = hasProfessorPrefix ? `[Professor] ${content}` : content;
    const { data: updated, error } = await admin
      .from("chat_messages_v2")
      .update({ content: stored })
      .eq("id", data.messageId)
      .eq("user_id", userId)
      .eq("role", "user")
      .select("id, role, content, attachments, created_at")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!updated) throw new Error("That message could not be edited");

    return {
      id: updated.id,
      role: updated.role as "user" | "assistant" | "system",
      content: updated.content ?? "",
      attachments: await resignForUser(supabase, updated.attachments, userId),
      sources: null as WebHit[] | null,
      created_at: updated.created_at,
    };
  });

// -------- Send chat message --------

const sendSchema = z.object({
  threadId: z.string().uuid(),
  content: z.string().min(1).max(4000),
  attachments: z
    .array(
      z.object({
        path: z.string(),
        name: z.string(),
        mimeType: z.string(),
      }),
    )
    .default([]),
  mode: z
    .enum(["study-buddy", "drill", "waec", "neco", "blueprint", "paper", "pastq"])
    .default("study-buddy"),
  style: z.enum(REPLY_STYLE_KEYS).default("balanced"),
  model: z.enum(["fast", "deep"]).default("fast"),
});

export const sendChatMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => sendSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    if (matchesExamQuestion(data.content, await liveExamQuestions(supabase, userId))) {
      throw new Error(EXAM_BLOCK_MESSAGE);
    }

    // Sign attachments first so pictures can be checked before anything
    // is saved or quota is spent.
    const signed: Attachment[] = [];
    for (const a of data.attachments) {
      const url = await signAttachment(supabase, a.path);
      if (url) signed.push({ url, path: a.path, name: a.name, mimeType: a.mimeType });
    }

    // Safe retry after a provider failure: the first attempt already saved
    // this user message (only the answer failed), so reuse that saved turn.
    // Skipping re-moderation, re-quota and re-insert here means the retry
    // cannot duplicate the student's message or charge chat quota twice.
    const isRetry = await lastMessageIsUnsentRetry(supabase, data.threadId, data.content);

    if (!isRetry) {
      // Chat moderation: banned users and 18+ text/pictures are blocked here,
      // before the user message is inserted. A proven offence records a
      // strike (week -> month -> permanent chat ban).
      await assertChatAllowed({
        userId,
        source: "augur_ai",
        text: data.content,
        imageUrls: signed.filter((a) => a.mimeType?.startsWith("image/")).map((a) => a.url),
      });

      await enforceQuota(supabase, userId, "chat");

      // Insert user message
      const { error: userErr } = await (supabase as any).from("chat_messages_v2").insert({
        thread_id: data.threadId,
        user_id: userId,
        role: "user",
        content: data.content,
        attachments: signed,
      });
      if (userErr) throw new Error(userErr.message);
    }
    const tier = await getTier(supabase, userId);
    const budget = isPremiumTier(tier) ? TIER_BUDGET.premium : TIER_BUDGET.free;

    // Study Buddy always uses the fast model. Legacy mode/model values from
    // old clients are ignored so there is no Fast/Deep mixing and no resurrected
    // drill/blueprint modes in Study Buddy.
    const mode: ChatMode = "study-buddy";

    // Last 20 messages only (newest 20, flipped back to chronological), each
    // sliced to 2000 chars — this + no memory block is the main speed win.
    const { data: rawHistory } = await (supabase as any)
      .from("chat_messages_v2")
      .select("role, content, attachments")
      .eq("thread_id", data.threadId)
      .order("created_at", { ascending: false })
      .limit(budget.historyLimit);
    const historyRaw = (((rawHistory as any[]) ?? []).reverse()) as any[];
    const history = await Promise.all(
      historyRaw.map(async (h) => ({
        ...h,
        attachments: await resignForUser(supabase, h.attachments, userId),
      })),
    );

    // Student context + web lookup in parallel instead of sequentially.
    const [who, web] = await Promise.all([
      studentContext(supabase, userId),
      webContext(data.content, mode, false),
    ]);
    const live = web.context;
    const webHits = web.hits;

    const systemContent = [SYSTEM_PROMPT, todayLine(), MODE_PROMPTS[mode], REPLY_STYLES[data.style].prompt, who, libraryHint(data.content), live]
      .filter(Boolean)
      .join("\n\n");
    const messages: ChatMsg[] = [{ role: "system", content: systemContent }];

    for (const h of history) {
      const text = String(h.content ?? "").slice(0, 2000);
      const parts: Array<Record<string, unknown>> = [{ type: "text", text }];
      if (Array.isArray(h.attachments)) {
        for (const att of h.attachments as Attachment[]) {
          if (att.mimeType?.startsWith("image/")) {
            parts.push({ type: "image_url", image_url: { url: att.url } });
          } else if (att.mimeType === "application/pdf") {
            parts.push({
              type: "file",
              file: { filename: att.name, file_data: att.url },
            });
          }
        }
      }
      messages.push({ role: h.role, content: parts.length > 1 ? parts : text });
    }

    const assistantContent = guardAssistantText(
      cleanAugurText(
        await callGateway(messages, AI_MODELS.fast.model, { maxTokens: budget.maxTokens }),
      ),
    );

    // Save assistant reply WITHOUT `sources` — the live table has no such
    // column (PostgREST schema-cache error: "Could not find the 'sources'
    // column of 'chat_messages_v2'"). Web hits travel only in the return value.
    const { error: aErr } = await (supabase as any).from("chat_messages_v2").insert({
      thread_id: data.threadId,
      user_id: userId,
      role: "assistant",
      content: assistantContent,
      attachments: [],
    });
    if (aErr) throw new Error(aErr.message);

    // Touch thread & auto-title if still default
    const { data: thread } = await (supabase as any)
      .from("chat_threads")
      .select("title")
      .eq("id", data.threadId)
      .single();
    const patch: any = { updated_at: new Date().toISOString() };
    if ((thread as any)?.title === "New chat") {
      patch.title = data.content.slice(0, 60);
    }
    await (supabase as any).from("chat_threads").update(patch).eq("id", data.threadId);

    // Memory update is best-effort and must not block the reply.
    void updateMemory(supabase, userId, data.content, assistantContent).catch(() => {});

    return { ok: true, reply: assistantContent, sources: webHits };
  });

// -------- Flashcards from PDF/image --------

const flashSchema = z.object({
  attachmentPath: z.string(),
  mimeType: z.string(),
  name: z.string(),
});

export const generateFlashcardsFromAttachment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => flashSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await enforceQuota(supabase, userId, "flashcards");
    const url = await signAttachment(supabase, data.attachmentPath);
    if (!url) throw new Error("Could not access file");

    // Register PDF document row (for read-to-earn tracking)
    let pdfId: string | null = null;
    if (data.mimeType === "application/pdf" || data.mimeType.startsWith("image/")) {
      const { data: doc } = await (supabase as any)
        .from("pdf_documents")
        .insert({
          user_id: userId,
          storage_path: data.attachmentPath,
          title: data.name,
          mime_type: data.mimeType,
          page_count: 1,
        })
        .select()
        .single();
      pdfId = (doc as any)?.id ?? null;
    }

    const userParts: Array<Record<string, unknown>> = [
      {
        type: "text",
        text: 'Generate 8 study flashcards from this material. Respond with ONLY a JSON array like [{"q":"question","a":"answer"}]. No prose, no code fences.',
      },
    ];
    if (data.mimeType.startsWith("image/")) {
      userParts.push({ type: "image_url", image_url: { url } });
    } else {
      userParts.push({ type: "file", file: { filename: data.name, file_data: url } });
    }

    const raw = await callGateway([
      { role: "system", content: "You are an expert tutor who creates concise, high-yield flashcards." },
      { role: "user", content: userParts },
    ]);

    // Extract JSON array
    const match = raw.match(/\[[\s\S]*\]/);
    if (!match) throw new Error("AI did not return a valid card set");
    let cards: Array<{ q: string; a: string }>;
    try {
      cards = JSON.parse(match[0]);
    } catch {
      throw new Error("AI response was not valid JSON");
    }
    cards = cards.filter((c) => c?.q && c?.a).slice(0, 12);
    if (cards.length === 0) throw new Error("No cards generated");

    const deckName = data.name.replace(/\.(pdf|png|jpg|jpeg|webp)$/i, "").slice(0, 60);
    const rows = cards.map((c) => ({
      user_id: userId,
      source_pdf_id: pdfId,
      deck_name: deckName,
      question: c.q,
      answer: c.a,
    }));
    const { error } = await (supabase as any).from("flashcards").insert(rows);
    if (error) throw new Error(error.message);

    return { deckName, cards, pdfId };
  });

/** Structured AI summarizer for an uploaded PDF/image: key points, definitions, formulas. */
export const summariseAttachment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => flashSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    // Shares the flashcards daily bucket (5/day free) — one study-tool allowance.
    await enforceQuota(supabase, userId, "flashcards");
    const url = await signAttachment(supabase, data.attachmentPath);
    if (!url) throw new Error("Could not access file");

    const userParts: Array<Record<string, unknown>> = [
      {
        type: "text",
        text: 'Produce a tight structured study summary of this material with these headings, in this exact order:\n1. KEY POINTS — the 5-8 ideas that matter\n2. DEFINITIONS — key terms defined plainly\n3. FORMULAS — every formula with what each symbol means (or "none")\n4. WATCH OUTS — common exam traps and mistakes\nPlain text lines, no markdown tables, no code fences.',
      },
    ];
    if (data.mimeType.startsWith("image/")) {
      userParts.push({ type: "image_url", image_url: { url } });
    } else {
      userParts.push({ type: "file", file: { filename: data.name, file_data: url } });
    }

    const summary = cleanAugurText(
      await callGateway(
        [
          { role: "system", content: "You are an expert tutor who turns dense notes into a structured, high-yield summary." },
          { role: "user", content: userParts },
        ],
        AI_MODELS.fast.model,
        { maxTokens: 900 },
      ),
    );
    if (!summary.trim()) throw new Error("AI did not return a summary");
    const deckName = data.name.replace(/\.(pdf|png|jpg|jpeg|webp)$/i, "").slice(0, 60);
    return { deckName, summary };
  });

// -------- Read-to-earn --------

const xpSchema = z.object({
  pdfId: z.string().uuid(),
  page: z.number().int().min(1).max(500),
  dwellMs: z.number().int().min(0),
});

export const awardReadingXp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => xpSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    if (data.dwellMs < 15000) {
      return { awarded: 0, reason: "keep reading — minimum 15 seconds per page" };
    }

    // Insert dedupe event (unique index prevents double-award)
    const points = 1;
    const { error: evErr } = await (supabase as any).from("xp_events").insert({
      user_id: userId,
      kind: "pdf_page_read",
      points,
      meta: { pdf_id: data.pdfId, page: data.page },
    });
    if (evErr) {
      if (evErr.code === "23505") return { awarded: 0, reason: "already rewarded" };
      throw new Error(evErr.message);
    }

    // Daily cap
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const { count } = await (supabase as any)
      .from("xp_events")
      .select("*", { count: "exact", head: true })
      .eq("user_id", userId)
      .gte("created_at", today.toISOString());
    if ((count ?? 0) > 200) return { awarded: 0, reason: "daily reading cap reached" };

    // Award XP through the validated server routine — users cannot write user_xp directly.
    const { data: xpRow, error: xpErr } = await (supabase as any).rpc("add_user_xp", {
      _points: points,
      _level_divisor: 50,
    });
    if (xpErr) throw new Error(xpErr.message);
    const row = Array.isArray(xpRow) ? xpRow[0] : xpRow;

    return { awarded: points, total: row?.xp ?? 0, level: row?.level ?? 1 };
  });

export const getMyXp = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await (context.supabase as any).from("user_xp")
      .select("xp, level, show_on_leaderboard")
      .eq("user_id", context.userId)
      .maybeSingle();
    return (data as any) ?? { xp: 0, level: 1, show_on_leaderboard: true };
  });

export const getLeaderboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: xp } = await (context.supabase as any).from("user_xp")
      .select("user_id, xp, level")
      .eq("show_on_leaderboard", true)
      .order("xp", { ascending: false })
      .limit(20);
    if (!xp || xp.length === 0) return [];
    const ids = (xp as any[]).map((r) => r.user_id);
    const { data: profiles } = await context.supabase
      .from("profiles")
      .select("id, display_name, avatar_url, username")
      .in("id", ids);
    const map = new Map<string, any>();
    for (const p of (profiles as any[]) ?? []) map.set(p.id, p);
    return (xp as any[]).map((r) => ({
      user_id: r.user_id,
      xp: r.xp,
      level: r.level,
      display_name: map.get(r.user_id)?.display_name ?? (map.get(r.user_id)?.username ? `@${map.get(r.user_id).username}` : "Student"),
      username: map.get(r.user_id)?.username ?? null,
      avatar_url: map.get(r.user_id)?.avatar_url ?? null,
    }));
  });


export const XP_PER_STUDIED_DAY = 10;

export const awardStudyDayXp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const points = 10;
    const { error: evErr } = await (supabase as any).from("xp_events").insert({
      user_id: userId,
      kind: "study_plan_day",
      points,
      meta: { date: data.date },
    });
    if (evErr) {
      if (evErr.code === "23505") return { awarded: 0, reason: "already rewarded" };
      throw new Error(evErr.message);
    }
    const { data: xpRow, error: xpErr } = await (supabase as any).rpc("add_user_xp", {
      _points: points,
      _level_divisor: 50,
    });
    if (xpErr) throw new Error(xpErr.message);
    const row = Array.isArray(xpRow) ? xpRow[0] : xpRow;
    return { awarded: points, total: row?.xp ?? 0, level: row?.level ?? 1 };
  });

export const getPdfSignedUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ pdfId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: doc, error } = await (context.supabase as any).from("pdf_documents")
      .select("*")
      .eq("id", data.pdfId)
      .single();
    if (error || !doc) throw new Error("PDF not found");
    const url = await signAttachment(context.supabase, (doc as any).storage_path);
    return { url, title: (doc as any).title, mimeType: (doc as any).mime_type, pageCount: (doc as any).page_count };
  });

// -------- Ask the Professor (premium-only) --------

/**
 * Grounds a Professor answer in the actual Augur course material for any course
 * code the student mentions: curated notes when we have them, catalogue facts
 * (department, faculty, level, units) otherwise.
 */
function courseContext(question: string) {
  const codes = question.toUpperCase().match(/\b[A-Z]{2,4}\s?\d{3}\b/g) ?? [];
  if (codes.length === 0) return "";
  const norm = (c: string) => c.replace(/\s+/g, "").toUpperCase();
  const hits = LIBRARY_INDEX.filter((e) => codes.some((c) => norm(c) === norm(e.code))).slice(0, 3);
  if (hits.length === 0) return "";

  const blocks = hits.map((h) => {
    const curated = h.curatedId ? LIBRARY.find((i) => i.id === h.curatedId) : null;
    const head = `${h.code} ${h.title}, ${h.department}, ${h.faculty}, ${h.level} level, ${h.units} units.`;
    if (!curated) return head;
    const notes = curated.sections
      .slice(0, 4)
      .map((s) => `${s.heading}: ${s.body.slice(0, 700)}`)
      .join("\n");
    return `${head}\nAugur library summary: ${curated.summary}\n${notes}`;
  });

  return `\n\nCOURSE CONTEXT from the Augur library, use it as the authoritative syllabus for this student and stay consistent with it. Tell the student they can read the full notes and earn reading XP at /library.\n${blocks.join(
    "\n\n",
  )}`;
}

export const askLecturer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ threadId: z.string().uuid(), question: z.string().min(3).max(2000), model: z.enum(["fast", "deep"]).default("deep") }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    // Professor Augur free time use: free users may call with a client-governed
    // 4-hour token budget (25 tokens, text=1 image=3). Lecturer tier is unlimited.
    // No server quota gate here — the client blocks exhausted sends + handoff.
    if (matchesExamQuestion(data.question, await liveExamQuestions(supabase, userId))) {
      throw new Error(EXAM_BLOCK_MESSAGE);
    }

    // History first: on a safe retry the saved question is the newest turn,
    // and moderation/insert below are skipped so the prompt is not saved
    // (or sent to the model) a second time.
    // Last 20 turns only, 2000 chars each (was 200 x 4000 — very slow + heavy).
    const { data: past } = await (supabase as any)
      .from("chat_messages_v2")
      .select("role, content")
      .eq("thread_id", data.threadId)
      .order("created_at", { ascending: false })
      .limit(TIER_BUDGET.premium.historyLimit);

    const isRetry = isUnsentRetry(((past as any[]) ?? [])[0], data.question);

    // Chat moderation: banned users and 18+ text are blocked before the
    // question is saved. A proven offence records a strike. (Skipped on a
    // safe retry — the same question was already checked and saved.)
    if (!isRetry) {
      await assertChatAllowed({ userId, source: "professor", text: data.question });
    }

    const history: ChatMsg[] = ((past as any[]) ?? [])
      .reverse()
      .filter((m) => m.role === "user" || m.role === "assistant")
      .map((m) => ({
        role: m.role as "user" | "assistant",
        content: String(m.content ?? "").replace(/^\[Professor\]\s*/, "").slice(0, 2000),
      }));

    // Student context + forced web lookup (Professor only) in parallel.
    const [who, web] = await Promise.all([
      studentContext(supabase, userId),
      webContext(data.question, "study-buddy", true),
    ]);
    const live = web.context;
    const webHits = web.hits;

    if (!isRetry) {
      await (supabase as any).from("chat_messages_v2").insert({
        thread_id: data.threadId,
        user_id: userId,
        role: "user",
        content: `[Professor] ${data.question}`,
        attachments: [],
      });
    }

    // Professor always uses the deep/pro model — the request's model field is
    // ignored so "fast Professor" can never happen (and vice versa below).
    const promptMessages: ChatMsg[] = [
      {
        role: "system",
        content: `${LECTURER_PROMPT}\n\n${todayLine()}${who}${courseContext(data.question)}${libraryHint(data.question)}${live}`,
      },
      ...history,
    ];
    // On a safe retry the saved question is already the last history turn;
    // appending it again would send the same prompt twice.
    if (!isRetry) promptMessages.push({ role: "user", content: data.question });

    const reply = guardAssistantText(cleanAugurText(
      await callGateway(promptMessages, AI_MODELS.deep.model, { maxTokens: PROFESSOR_MAX_TOKENS }),
    ));

    // No `sources` column in the live table — never insert it.
    await (supabase as any).from("chat_messages_v2").insert({
      thread_id: data.threadId,
      user_id: userId,
      role: "assistant",
      content: reply,
      attachments: [],
    });

    // Touch thread & auto-title if still default (keeps Professor in Recent).
    const { data: thread } = await (supabase as any)
      .from("chat_threads")
      .select("title")
      .eq("id", data.threadId)
      .single();
    const patch: any = { updated_at: new Date().toISOString() };
    if ((thread as any)?.title === "New chat") {
      patch.title = data.question.slice(0, 60);
    }
    await (supabase as any).from("chat_threads").update(patch).eq("id", data.threadId);

    void updateMemory(supabase, userId, data.question, reply).catch(() => {});

    return { ok: true, reply, sources: webHits };
  });

/** What Augur currently remembers about the signed in student. */
export const getMyMemory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await (context.supabase as any)
      .from("user_memory")
      .select("summary, updated_at")
      .eq("user_id", context.userId)
      .maybeSingle();
    return { summary: (data as any)?.summary ?? "", updatedAt: (data as any)?.updated_at ?? null };
  });

/** Lets a student wipe what Augur remembers about them. */
export const clearMyMemory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await (context.supabase as any).from("user_memory").delete().eq("user_id", context.userId);
    return { ok: true };
  });


// -------- Usage + profile helpers --------

export const getMyUsage = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const limits = { chat: FREE_CHAT_LIMIT, flashcards: 5, lecturer: 25 };
    // Prefer the RPC; on any error fall back to counting today's user messages
    // so the usage banner never breaks the chat module.
    try {
      const { data, error } = await supabase.rpc("my_usage_today");
      if (error) throw error;
      const map: Record<string, number> = { chat: 0, flashcards: 0, lecturer: 0 };
      for (const row of ((data as any[]) ?? [])) {
        if (row.feature in map) map[row.feature] = row.count as number;
      }
      return { limits, used: map };
    } catch (e: any) {
      const used = await countChatMessagesToday(supabase, userId);
      return { limits, used: { chat: used, flashcards: 0, lecturer: 0 } };
    }
  });

export const getMyProfileBadges = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await (context.supabase as any)
      .from("profiles")
      .select("is_verified_student, verified_domain, subscription_tier, display_name, avatar_url")
      .eq("id", context.userId)
      .maybeSingle();
    return (data as any) ?? {
      is_verified_student: false,
      verified_domain: null,
      subscription_tier: "free",
      display_name: null,
      avatar_url: null,
    };
  });


// -------- What the student actually uses --------

export const logFeatureUse = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ feature: z.string().min(1).max(40) }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: existing } = await (supabase as any)
      .from("feature_usage")
      .select("count")
      .eq("user_id", userId)
      .eq("feature", data.feature)
      .maybeSingle();
    await (supabase as any).from("feature_usage").upsert(
      {
        user_id: userId,
        feature: data.feature,
        count: ((existing as any)?.count ?? 0) + 1,
        last_used_at: new Date().toISOString(),
      },
      { onConflict: "user_id,feature" },
    );
    return { ok: true };
  });

export const getMyFeatureUsage = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await (context.supabase as any)
      .from("feature_usage")
      .select("feature, count, last_used_at")
      .eq("user_id", context.userId)
      .order("count", { ascending: false });
    return { usage: (data as any[]) ?? [] };
  });
