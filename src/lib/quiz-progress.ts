/**
 * Offline quiz progress — localStorage only, no sign-in, no server.
 * Draft answers survive refresh / offline / PWA close;
 * best + last scores are kept per quiz set.
 */
const DRAFT_KEY = (setId: string) => `auguredu_quiz_draft_${setId}`;
const BEST_KEY = "auguredu_quiz_best_v1";

export type QuizBest = {
  best: number;
  attempts: number;
  lastScore: number;
  lastAt: number;
};

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function safeSet(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}
function safeDel(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {}
}

export function saveDraft(setId: string, picked: number[]) {
  if (!setId) return;
  safeSet(DRAFT_KEY(setId), JSON.stringify({ setId, picked, updatedAt: Date.now() }));
}

export function loadDraft(setId: string): number[] | null {
  const raw = safeGet(DRAFT_KEY(setId));
  if (!raw) return null;
  try {
    const data = JSON.parse(raw);
    if (Array.isArray(data?.picked) && data.picked.length > 0) return data.picked as number[];
  } catch {}
  return null;
}

export function clearDraft(setId: string) {
  safeDel(DRAFT_KEY(setId));
}

export function loadBestMap(): Record<string, QuizBest> {
  const raw = safeGet(BEST_KEY);
  if (!raw) return {};
  try {
    return JSON.parse(raw) as Record<string, QuizBest>;
  } catch {
    return {};
  }
}

export function saveResult(setId: string, score: number) {
  if (!setId) return;
  const map = loadBestMap();
  const prev = map[setId];
  map[setId] = {
    best: prev ? Math.max(prev.best, score) : score,
    attempts: (prev?.attempts ?? 0) + 1,
    lastScore: score,
    lastAt: Date.now(),
  };
  safeSet(BEST_KEY, JSON.stringify(map));
  clearDraft(setId);
}
