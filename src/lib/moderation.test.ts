import { describe, it, expect } from "vitest";
import {
  checkTextModeration,
  isTextBlockedByModeration,
  banTierForStrike,
  banUntilForStrike,
  violationMessage,
  parseImageVerdict,
} from "./moderation";

describe("text moderation - blocks explicit 18+ content", () => {
  it("blocks plain explicit slang", () => {
    expect(checkTextModeration("lets fuck now").blocked).toBe(true);
    expect(checkTextModeration("watch this porn video").category).toBe("porn_link");
  });

  it("blocks leet and dotted evasion", () => {
    expect(isTextBlockedByModeration("check this p0rn site")).toBe(true);
    expect(isTextBlockedByModeration("f.u.c.k you")).toBe(true);
    expect(isTextBlockedByModeration("fuuuck")).toBe(true);
  });

  it("blocks nude solicitation", () => {
    expect(checkTextModeration("send me your nudes").category).toBe("sexual_solicitation");
    expect(checkTextModeration("send nude pics pls").blocked).toBe(true);
  });

  it("blocks porn links and domains", () => {
    expect(checkTextModeration("free xxx videos here").blocked).toBe(true);
    expect(checkTextModeration("go to pornhub now").category).toBe("porn_link");
    expect(checkTextModeration("my onlyfans link").blocked).toBe(true);
  });

  it("blocks minor-safety sexual content", () => {
    expect(checkTextModeration("underage sex pics").category).toBe("minor_safety");
    expect(checkTextModeration("child porn").category).toBe("minor_safety");
  });

  it("blocks contextual sex talk outside a study context", () => {
    expect(isTextBlockedByModeration("I want sex")).toBe(true);
    expect(isTextBlockedByModeration("s e x tonight?")).toBe(true);
  });
});

describe("text moderation - allows study talk", () => {
  it("allows biology and health questions", () => {
    expect(isTextBlockedByModeration("explain sexual reproduction in plants with a diagram")).toBe(false);
    expect(isTextBlockedByModeration("How do condoms prevent HIV? WAEC question")).toBe(false);
    expect(isTextBlockedByModeration("describe the anatomy of sex organs")).toBe(false);
  });

  it("allows cum laude and ordinary chat", () => {
    expect(isTextBlockedByModeration("she graduated cum laude")).toBe(false);
    expect(isTextBlockedByModeration("hello, can we form a study group?")).toBe(false);
    expect(isTextBlockedByModeration("")).toBe(false);
  });

  it("does not ban mild profanity alone", () => {
    expect(isTextBlockedByModeration("damn, this integral is hard")).toBe(false);
    expect(isTextBlockedByModeration("shit, I missed the lecture")).toBe(false);
  });
});

describe("ban ladder", () => {
  it("is a week, then a month, then permanent", () => {
    expect(banTierForStrike(1)).toMatchObject({ permanent: false, days: 7 });
    expect(banTierForStrike(2)).toMatchObject({ permanent: false, days: 30 });
    expect(banTierForStrike(3)).toMatchObject({ permanent: true, days: null });
    expect(banTierForStrike(9)).toMatchObject({ permanent: true, days: null });
  });

  it("computes ban end dates and warns about the next step", () => {
    const from = new Date("2026-12-14T00:00:00Z");
    expect(banUntilForStrike(1, from)).toBe("2026-12-21T00:00:00.000Z");
    expect(banUntilForStrike(3, from)).toBeNull();
    expect(violationMessage("explicit_text", 1)).toContain("a month-long");
    expect(violationMessage("explicit_image", 2)).toContain("permanent");
    expect(violationMessage("explicit_text", 3)).toContain("permanently");
  });
});

describe("image verdict parsing", () => {
  it("reads strict JSON verdicts", () => {
    expect(parseImageVerdict('{"verdict":"explicit"}').verdict).toBe("explicit");
    expect(parseImageVerdict('{"verdict":"safe"}').verdict).toBe("safe");
    expect(parseImageVerdict('{"explicit":true,"reason":"nudity"}').verdict).toBe("explicit");
  });

  it("reads prose and treats unclear replies as unknown", () => {
    expect(parseImageVerdict("This image is explicit.").verdict).toBe("explicit");
    expect(parseImageVerdict("The image is safe.").verdict).toBe("safe");
    expect(parseImageVerdict("I cannot tell").verdict).toBe("unknown");
    expect(parseImageVerdict("").verdict).toBe("unknown");
  });
});
