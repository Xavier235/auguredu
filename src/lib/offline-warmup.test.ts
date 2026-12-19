import { describe, expect, it } from "vitest";
import { extractAssetUrls, warmCoreRoutes } from "./offline-warmup";

describe("extractAssetUrls", () => {
  it("collects same-origin js/css asset urls and ignores the rest", () => {
    const html = [
      '<link href="/assets/styles-abc.css" rel="stylesheet">',
      '<script type="module" src="/assets/index-def.js"></script>',
      '<link rel="modulepreload" href="/assets/quiz-ghi.js">',
      '<link rel="icon" href="/icon-192.png">',
      '<script src="https://www.clarity.ms/tag/x"></script>',
      '<a href="/quiz">Quiz</a>',
    ].join("\n");
    expect(extractAssetUrls(html)).toEqual([
      "/assets/styles-abc.css",
      "/assets/index-def.js",
      "/assets/quiz-ghi.js",
    ]);
  });

  it("warmCoreRoutes is a no-op without a window", async () => {
    await expect(warmCoreRoutes()).resolves.toBeUndefined();
  });
});
