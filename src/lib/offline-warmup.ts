/**
 * Warm the offline cache after a page has loaded online.
 *
 * The service worker precaches the core study route documents at
 * install time. This client pass fetches those same documents (at
 * most every 12 hours, only while online), reads the JS/CSS assets
 * each document preloads, and fetches any asset the cache is missing
 * so the route chunks are there when the device goes offline.
 * Navigations stay network-first in the service worker, so a warmed
 * copy never blocks a fresher deploy.
 */
export const CORE_ROUTES = ["/", "/quiz", "/cbt", "/predictor", "/courses", "/library", "/exam"];

const WARM_KEY = "auguredu_offline_warm_at_v65";
const WARM_INTERVAL_MS = 12 * 60 * 60 * 1000;

export function extractAssetUrls(html: string): string[] {
  const urls = new Set<string>();
  for (const match of html.matchAll(/(?:src|href)="([^"]+?\.(?:js|css)(?:\?[^"]*)?)"/g)) {
    const url = match[1];
    if (url.startsWith("/assets/")) urls.add(url);
  }
  return [...urls];
}

export async function warmCoreRoutes(): Promise<void> {
  if (typeof window === "undefined") return;
  if (typeof navigator !== "undefined" && !navigator.onLine) return;
  if (!("caches" in window)) return;
  try {
    const at = Number(window.localStorage.getItem(WARM_KEY) || 0);
    if (Date.now() - at < WARM_INTERVAL_MS) return;
    window.localStorage.setItem(WARM_KEY, String(Date.now()));
  } catch {
    return;
  }
  for (const route of CORE_ROUTES) {
    try {
      const res = await fetch(route, {
        headers: { Accept: "text/html" },
        credentials: "same-origin",
      });
      if (!res.ok) continue;
      const html = await res.text();
      for (const url of extractAssetUrls(html)) {
        const cached = await caches.match(url, { ignoreSearch: true }).catch(() => undefined);
        if (cached) continue;
        try {
          await fetch(url, { credentials: "same-origin" });
        } catch {}
      }
    } catch {}
  }
}
