import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Safari fix (30 Dec 2026, SW v71): Debola reported Safari would not load
// AugurEdu. In Safari Private Browsing the service worker is unavailable —
// navigator.serviceWorker can be present but undefined, and register() can
// throw synchronously. The old `"serviceWorker" in navigator` guard passed
// in that case, register() threw inside the root effect, and the error
// boundary replaced the whole page with "This page didn't load".
// Registration must check the worker is actually usable and never throw.
describe("service-worker registration guard (Safari Private)", () => {
  const root = readFileSync(join(process.cwd(), "src/routes/__root.tsx"), "utf8");
  const warm = readFileSync(join(process.cwd(), "src/lib/offline-warmup.ts"), "utf8");
  const reminders = readFileSync(join(process.cwd(), "src/lib/reminders.ts"), "utf8");

  it("checks navigator.serviceWorker is usable, not just present", () => {
    expect(root).toContain("if (!navigator.serviceWorker) return;");
    expect(root).not.toContain('!("serviceWorker" in navigator)');
    expect(warm).not.toContain('if ("serviceWorker" in navigator)');
    expect(reminders).not.toContain('if ("serviceWorker" in navigator)');
  });

  it("never lets a synchronous register() throw break the page", () => {
    expect(root).toContain("try {");
    expect(root).toContain('navigator.serviceWorker.register("/sw.js")');
    expect(root).toContain("} catch { /* no worker available here");
  });

  it("guards the visibility-change update check too", () => {
    const onFocus = root.slice(root.indexOf("const onFocus"));
    expect(onFocus.slice(0, 400)).toContain("if (!navigator.serviceWorker) return;");
  });
});
