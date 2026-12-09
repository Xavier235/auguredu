// Guest + signed-in prediction history (localStorage mirror).
// Signed-in users still save to Supabase via predictor.tsx; this keeps a
// device-local copy so guests and offline users keep their history too.
import type { PredictorInput, PredictorResult } from "./predictor";

export type HistoryEntry = {
  id: string;
  createdAt: number;
  input: PredictorInput;
  result: PredictorResult;
  label: string;
};

const KEY = "auguredu_prediction_history_v1";
const MAX = 50;

export function loadHistory(): HistoryEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch { return []; }
}

export function saveHistory(input: PredictorInput, result: PredictorResult): HistoryEntry[] {
  const top = result.topCourses[0];
  const entry: HistoryEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: Date.now(),
    input,
    result,
    label: top ? `${top.course} (JAMB ${input.jambScore})` : `JAMB ${input.jambScore}`,
  };
  const next = [entry, ...loadHistory()].slice(0, MAX);
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch {}
  return next;
}

export function deleteHistory(id: string): HistoryEntry[] {
  const next = loadHistory().filter(e => e.id !== id);
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch {}
  return next;
}

export function exportHistory(entries: HistoryEntry[]) {
  const blob = new Blob([JSON.stringify(entries, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Auguredu-predictions-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
