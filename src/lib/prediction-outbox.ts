/**
 * Local-first outbox for predictor profile saves.
 *
 * A save made with no connection is kept in this device's localStorage
 * with a stable client id, shown as saved on this device, and flushed
 * to Supabase on the next online event / app load when a session
 * exists. Items are removed only after the server confirms the
 * insert, and the stable id de-dupes repeated taps to one queue entry.
 * Only predictor saves use this — never chat, marketplace, wallet or
 * payment actions.
 */
export type PredictionPayload = {
  user_id: string;
  label: string;
  input: unknown;
  result: unknown;
  jamb_score: number;
  aggregate_score: number;
  top_course: string | null;
  top_course_chance: number | null;
};

export type QueuedPrediction = {
  clientId: string;
  userId: string;
  createdAt: number;
  payload: PredictionPayload;
};

export const PREDICTIONS_SYNCED_EVENT = "auguredu:predictions-synced";

const KEY = "auguredu_prediction_outbox_v1";
let flushing: Promise<string[]> | null = null;

function storage(): Storage | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

/** Stable id for one payload: same save tapped twice stays one entry. */
export function predictionClientId(payload: PredictionPayload): string {
  const raw = JSON.stringify(payload);
  let hash = 0x811c9dc5;
  for (let i = 0; i < raw.length; i++) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `pred-${payload.user_id}-${raw.length}-${hash.toString(36)}`;
}

export function loadOutbox(): QueuedPrediction[] {
  const store = storage();
  if (!store) return [];
  try {
    const raw = store.getItem(KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.filter(
      (item): item is QueuedPrediction =>
        !!item &&
        typeof item.clientId === "string" &&
        typeof item.userId === "string" &&
        !!item.payload &&
        typeof item.payload === "object",
    );
  } catch {
    return [];
  }
}

function saveOutbox(items: QueuedPrediction[]) {
  try {
    storage()?.setItem(KEY, JSON.stringify(items));
  } catch {}
}

export function enqueuePrediction(clientId: string, payload: PredictionPayload): QueuedPrediction {
  const existing = loadOutbox().find((item) => item.clientId === clientId);
  if (existing) return existing;
  const item: QueuedPrediction = {
    clientId,
    userId: payload.user_id,
    createdAt: Date.now(),
    payload,
  };
  saveOutbox([...loadOutbox(), item]);
  return item;
}

export function findQueuedPrediction(clientId: string): QueuedPrediction | undefined {
  return loadOutbox().find((item) => item.clientId === clientId);
}

export function removeQueuedPrediction(clientId: string) {
  saveOutbox(loadOutbox().filter((item) => item.clientId !== clientId));
}

/**
 * Flush queued saves for one user through the given inserter.
 * Stops at the first failure and keeps the rest queued for the next
 * online event. Returns the client ids confirmed synced this run.
 */
export function flushPredictionOutbox(
  userId: string,
  insert: (payload: PredictionPayload) => Promise<boolean>,
): Promise<string[]> {
  if (flushing) return flushing;
  flushing = (async () => {
    if (typeof navigator !== "undefined" && navigator.onLine === false) return [];
    const flushed: string[] = [];
    for (const item of loadOutbox().filter((entry) => entry.userId === userId)) {
      let ok = false;
      try {
        ok = await insert(item.payload);
      } catch {
        ok = false;
      }
      if (!ok) break;
      removeQueuedPrediction(item.clientId);
      flushed.push(item.clientId);
      try {
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent(PREDICTIONS_SYNCED_EVENT, { detail: { clientId: item.clientId } }),
          );
        }
      } catch {}
    }
    return flushed;
  })().finally(() => {
    flushing = null;
  });
  return flushing;
}
