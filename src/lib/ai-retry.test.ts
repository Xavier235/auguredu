import { describe, expect, it } from "vitest";
import {
  AI_BUSY_MESSAGE,
  AI_NO_ANSWER_MESSAGE,
  friendlyAiErrorMessage,
  isRetryableAiError,
  isUnsentRetry,
} from "./ai-retry";

// The exact banner text from Debola's 19 Dec screenshot.
const SCREENSHOT_503 =
  'AI error (503): {"error":{"code":503,"message":"This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.","status":"UNAVAILABLE"}}';

describe("friendlyAiErrorMessage", () => {
  it("turns the screenshot 503 into the friendly busy message with no raw detail", () => {
    const out = friendlyAiErrorMessage(SCREENSHOT_503);
    expect(out).toBe(AI_BUSY_MESSAGE);
    expect(out).not.toContain("503");
    expect(out).not.toContain("UNAVAILABLE");
    expect(out).not.toContain("high demand");
    expect(out).not.toContain("{");
    expect(out).not.toContain("error");
  });

  it("maps quota-style, missing-key and bare provider-JSON errors to the busy message", () => {
    expect(friendlyAiErrorMessage("AI error (429): RESOURCE_EXHAUSTED")).toBe(AI_BUSY_MESSAGE);
    expect(friendlyAiErrorMessage(new Error("Missing GEMINI_API_KEY"))).toBe(AI_BUSY_MESSAGE);
    expect(friendlyAiErrorMessage("API key not valid. Please pass a valid API key.")).toBe(AI_BUSY_MESSAGE);
    expect(
      friendlyAiErrorMessage('{"error":{"code":503,"message":"x","status":"UNAVAILABLE"}}'),
    ).toBe(AI_BUSY_MESSAGE);
    expect(friendlyAiErrorMessage("AI model not found (404): whatever")).toBe(AI_BUSY_MESSAGE);
  });

  it("passes known product messages through untouched", () => {
    const premium = "Premium feature — upgrade to continue";
    expect(friendlyAiErrorMessage(premium)).toBe(premium);
    expect(friendlyAiErrorMessage(AI_BUSY_MESSAGE)).toBe(AI_BUSY_MESSAGE);
    expect(friendlyAiErrorMessage(AI_NO_ANSWER_MESSAGE)).toBe(AI_NO_ANSWER_MESSAGE);
    expect(friendlyAiErrorMessage("Couldn't generate flashcards")).toBe(
      "Couldn't generate flashcards",
    );
  });

  it("gives empty errors a safe fallback", () => {
    expect(friendlyAiErrorMessage("")).toContain("Something went wrong");
    expect(friendlyAiErrorMessage(undefined)).toContain("Something went wrong");
    expect(friendlyAiErrorMessage(new Error(""))).toContain("Something went wrong");
  });
});

describe("isRetryableAiError", () => {
  it("is true only for the friendly provider-failure messages", () => {
    expect(isRetryableAiError(AI_BUSY_MESSAGE)).toBe(true);
    expect(isRetryableAiError(AI_NO_ANSWER_MESSAGE)).toBe(true);
    expect(isRetryableAiError(friendlyAiErrorMessage(SCREENSHOT_503))).toBe(true);
    expect(isRetryableAiError("Premium feature")).toBe(false);
    expect(isRetryableAiError(SCREENSHOT_503)).toBe(false);
    expect(isRetryableAiError("Something went wrong — please try again in a moment.")).toBe(false);
  });
});

describe("isUnsentRetry", () => {
  it("matches a saved user prompt with no answer yet", () => {
    expect(
      isUnsentRetry({ role: "user", content: "Explain photosynthesis" }, "Explain photosynthesis"),
    ).toBe(true);
  });

  it("strips the [Professor] prefix stored for Professor prompts", () => {
    expect(
      isUnsentRetry({ role: "user", content: "[Professor] Explain photosynthesis" }, "Explain photosynthesis"),
    ).toBe(true);
  });

  it("is false when an answer already followed (normal regenerate)", () => {
    expect(
      isUnsentRetry({ role: "assistant", content: "Photosynthesis is..." }, "Explain photosynthesis"),
    ).toBe(false);
  });

  it("preserves the prompt check: false for a different prompt or empty incoming text", () => {
    expect(isUnsentRetry({ role: "user", content: "Other question" }, "Explain photosynthesis")).toBe(false);
    expect(isUnsentRetry({ role: "user", content: "Explain photosynthesis" }, "")).toBe(false);
    expect(isUnsentRetry({ role: "user", content: "Explain photosynthesis" }, "   ")).toBe(false);
    expect(isUnsentRetry(null, "Explain photosynthesis")).toBe(false);
    expect(isUnsentRetry(undefined, "Explain photosynthesis")).toBe(false);
    expect(isUnsentRetry({ role: "user", content: "" }, "Explain photosynthesis")).toBe(false);
  });
});
