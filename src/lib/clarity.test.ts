import { afterEach, describe, expect, it } from "vitest";
import { loadClarityAnalytics } from "./clarity";

type AnyRecord = Record<string, unknown>;

function setFakeWindow(): { appended: AnyRecord[]; fakeWindow: AnyRecord } {
  const appended: AnyRecord[] = [];
  const fakeWindow: AnyRecord = {
    document: {
      createElement: () => ({}),
      head: { appendChild: (el: AnyRecord) => appended.push(el) },
      body: null,
      documentElement: { appendChild: (el: AnyRecord) => appended.push(el) },
    },
  };
  (globalThis as AnyRecord).window = fakeWindow;
  return { appended, fakeWindow };
}

describe("loadClarityAnalytics", () => {
  afterEach(() => {
    delete (globalThis as AnyRecord).window;
  });

  it("is a safe no-op without a window (server render)", () => {
    expect(loadClarityAnalytics()).toBe(false);
  });

  it("injects the Clarity tag exactly once", () => {
    const { appended, fakeWindow } = setFakeWindow();
    expect(loadClarityAnalytics()).toBe(true);
    expect(loadClarityAnalytics()).toBe(true);
    expect(appended).toHaveLength(1);
    expect(appended[0].src).toBe("https://www.clarity.ms/tag/zuy6ps86ee");
    expect(appended[0].async).toBe(true);
    expect(typeof fakeWindow.clarity).toBe("function");
  });
});
