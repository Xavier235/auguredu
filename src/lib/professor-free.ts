// Professor Augur free time use: 25 tokens per 4-hour window.
// Text = 1 token, image attachment = 3 tokens (images are heavy), regenerate = 1.
// Paid (Lecturer) users are unlimited and never touch this budget.

export const PROFESSOR_FREE_BUDGET = 25;
export const PROFESSOR_FREE_WINDOW_MS = 4 * 60 * 60 * 1000;
export const PROFESSOR_TEXT_COST = 1;
export const PROFESSOR_IMAGE_COST = 3;

const WIN_KEY_PREFIX = "augur_professor_free_v1";
const LAST_PROMPT_PREFIX = "augur_professor_last_prompt_v1";

let memWindow: Record<string, { windowStart: number; used: number }> = {};
let memLast: Record<string, string> = {};

function winKey(userId?: string | null) {
  return `${WIN_KEY_PREFIX}${userId ? `:${userId}` : ":guest"}`;
}
function lastKey(userId?: string | null) {
  return `${LAST_PROMPT_PREFIX}${userId ? `:${userId}` : ":guest"}`;
}

function readStore(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function writeStore(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage unavailable — in-memory fallback still works */
  }
}

export type ProfessorFreeState = {
  windowStart: number;
  used: number;
  remaining: number;
  refreshInMs: number;
  exhausted: boolean;
};

function freshState(now = Date.now()): ProfessorFreeState {
  return { windowStart: now, used: 0, remaining: PROFESSOR_FREE_BUDGET, refreshInMs: PROFESSOR_FREE_WINDOW_MS, exhausted: false };
}

/** SSR/hydration-safe placeholder: identical on server and first client render.
 *  The real stored window is loaded in useEffect after mount (see /chat). */
export function initialProfessorFreeState(): ProfessorFreeState {
  return { windowStart: 0, used: 0, remaining: PROFESSOR_FREE_BUDGET, refreshInMs: PROFESSOR_FREE_WINDOW_MS, exhausted: false };
}

export function getProfessorFreeState(userId?: string | null, now = Date.now()): ProfessorFreeState {
  const key = winKey(userId);
  let stored: { windowStart: number; used: number } | null = null;
  try {
    const raw = readStore(key);
    if (raw) stored = JSON.parse(raw);
  } catch {
    stored = null;
  }
  if (!stored) stored = memWindow[key] ?? null;
  if (!stored || typeof stored.windowStart !== "number" || now >= stored.windowStart + PROFESSOR_FREE_WINDOW_MS) {
    // Fresh window anchored at next use (now) — also covers first ever use.
    const s = freshState(now);
    memWindow[key] = { windowStart: s.windowStart, used: s.used };
    writeStore(key, JSON.stringify(memWindow[key]));
    return s;
  }
  const used = Math.max(0, Math.min(PROFESSOR_FREE_BUDGET, Number(stored.used) || 0));
  const remaining = Math.max(0, PROFESSOR_FREE_BUDGET - used);
  const refreshInMs = Math.max(0, stored.windowStart + PROFESSOR_FREE_WINDOW_MS - now);
  return { windowStart: stored.windowStart, used, remaining, refreshInMs, exhausted: remaining <= 0 };
}

/** Consume `cost` tokens. Returns the new state, or null if not enough left (nothing consumed). */
export function consumeProfessorTokens(cost: number, userId?: string | null, now = Date.now()): ProfessorFreeState | null {
  const key = winKey(userId);
  const cur = getProfessorFreeState(userId, now);
  if (cur.remaining < cost) return null;
  const nextUsed = cur.used + cost;
  const rec = { windowStart: cur.windowStart, used: nextUsed };
  memWindow[key] = rec;
  writeStore(key, JSON.stringify(rec));
  const remaining = Math.max(0, PROFESSOR_FREE_BUDGET - nextUsed);
  return {
    windowStart: cur.windowStart,
    used: nextUsed,
    remaining,
    refreshInMs: Math.max(0, cur.windowStart + PROFESSOR_FREE_WINDOW_MS - now),
    exhausted: remaining <= 0,
  };
}

export function saveLastProfessorPrompt(prompt: string, userId?: string | null) {
  if (!prompt || !prompt.trim()) return;
  memLast[lastKey(userId)] = prompt;
  writeStore(lastKey(userId), prompt);
}

export function getLastProfessorPrompt(userId?: string | null): string {
  const key = lastKey(userId);
  return readStore(key) ?? memLast[key] ?? "";
}

export function professorTokenCost(hasImage: boolean): number {
  return hasImage ? PROFESSOR_IMAGE_COST : PROFESSOR_TEXT_COST;
}

export function formatCountdown(ms: number): string {
  if (ms <= 0) return "0:00:00";
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
