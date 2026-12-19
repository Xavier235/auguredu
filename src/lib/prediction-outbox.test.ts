import { beforeEach, describe, expect, it } from "vitest";
import {
  enqueuePrediction,
  findQueuedPrediction,
  flushPredictionOutbox,
  loadOutbox,
  predictionClientId,
  type PredictionPayload,
} from "./prediction-outbox";

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(k: string) { return this.map.get(k) ?? null; }
  setItem(k: string, v: string) { this.map.set(k, String(v)); }
  removeItem(k: string) { this.map.delete(k); }
  clear() { this.map.clear(); }
}

const payload: PredictionPayload = {
  user_id: "user-1",
  label: "Computer Science (JAMB 250)",
  input: { jambScore: 250 },
  result: { aggregateScore: 70 },
  jamb_score: 250,
  aggregate_score: 70,
  top_course: "Computer Science",
  top_course_chance: 80,
};

beforeEach(() => {
  (globalThis as any).localStorage = new MemoryStorage();
  Object.defineProperty(globalThis, "navigator", { value: { onLine: true }, configurable: true });
});

describe("prediction outbox", () => {
  it("gives the same payload a stable client id", () => {
    expect(predictionClientId(payload)).toBe(predictionClientId({ ...payload }));
    expect(predictionClientId(payload)).not.toBe(
      predictionClientId({ ...payload, jamb_score: 251 }),
    );
  });

  it("de-dupes repeated enqueues of the same save", () => {
    const id = predictionClientId(payload);
    enqueuePrediction(id, payload);
    enqueuePrediction(id, payload);
    expect(loadOutbox()).toHaveLength(1);
    expect(findQueuedPrediction(id)?.payload.jamb_score).toBe(250);
  });

  it("flush removes confirmed saves and keeps failures queued", async () => {
    const id = predictionClientId(payload);
    enqueuePrediction(id, payload);
    const failing = await flushPredictionOutbox("user-1", async () => false);
    expect(failing).toEqual([]);
    expect(loadOutbox()).toHaveLength(1);

    // Another user's session must not flush this queue entry.
    const wrongUser = await flushPredictionOutbox("user-2", async () => true);
    expect(wrongUser).toEqual([]);
    expect(loadOutbox()).toHaveLength(1);

    const done = await flushPredictionOutbox("user-1", async () => true);
    expect(done).toEqual([id]);
    expect(loadOutbox()).toHaveLength(0);
  });
});
