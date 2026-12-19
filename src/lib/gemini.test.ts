import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AI_BUSY_MESSAGE, callGemini } from "./gemini";

const PROMPT = "Explain photosynthesis in one sentence";

const BUSY_503_BODY = {
  error: {
    code: 503,
    message:
      "This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.",
    status: "UNAVAILABLE",
  },
};

const OK_BODY = {
  candidates: [{ content: { parts: [{ text: "Plants make food from sunlight." }] } }],
};

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  // Fake, test-only value: it is never sent anywhere (fetch is stubbed).
  process.env.GEMINI_API_KEY = "test-key-for-unit-tests-only";
  delete process.env.GOOGLE_API_KEY;
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete process.env.GEMINI_API_KEY;
});

describe("callGemini provider-failure handling", () => {
  it("503 twice -> friendly busy message after exactly one bounded retry, no raw detail", async () => {
    fetchMock.mockResolvedValue(jsonResponse(503, BUSY_503_BODY));
    await expect(
      callGemini([{ role: "user", content: PROMPT }], "gemini-3.5-flash-lite"),
    ).rejects.toThrow(AI_BUSY_MESSAGE);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("503 then 200 -> resolves the answer text on the single retry", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(503, BUSY_503_BODY))
      .mockResolvedValueOnce(jsonResponse(200, OK_BODY));
    await expect(
      callGemini([{ role: "user", content: PROMPT }], "gemini-3.5-flash-lite"),
    ).resolves.toBe("Plants make food from sunlight.");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("sends the prompt exactly once per request body, so a retry cannot duplicate the turn", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(503, BUSY_503_BODY))
      .mockResolvedValueOnce(jsonResponse(200, OK_BODY));
    await callGemini([{ role: "user", content: PROMPT }], "gemini-3.5-flash-lite");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    for (const call of fetchMock.mock.calls) {
      const body = JSON.parse(String(call[1].body)) as { contents: unknown };
      const occurrences = JSON.stringify(body.contents).split(PROMPT).length - 1;
      expect(occurrences).toBe(1);
    }
  });

  it("does not retry a non-transient failure, and still hides the provider detail", async () => {
    fetchMock.mockResolvedValue(jsonResponse(400, { error: { message: "bad request detail" } }));
    await expect(
      callGemini([{ role: "user", content: PROMPT }], "gemini-3.5-flash-lite"),
    ).rejects.toThrow(AI_BUSY_MESSAGE);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("retries a network failure once, then fails friendly", async () => {
    fetchMock.mockRejectedValue(new Error("socket hang up"));
    await expect(
      callGemini([{ role: "user", content: PROMPT }], "gemini-3.5-flash-lite"),
    ).rejects.toThrow(AI_BUSY_MESSAGE);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
