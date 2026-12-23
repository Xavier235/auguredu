/**
 * Microsoft Clarity analytics loader.
 *
 * Clarity must not load before the visitor acknowledges the cookie
 * notice (see components/cookie-banner.tsx), so this is deliberately
 * NOT injected from the root head. The banner calls
 * loadClarityAnalytics() only after acknowledgement -- either a stored
 * acknowledgement from an earlier visit or a fresh tap this session.
 * Safe to call repeatedly: later calls are no-ops.
 */
const CLARITY_PROJECT_ID = "zuy6ps86ee";

declare global {
  interface Window {
    clarity?: ((...args: unknown[]) => void) & { q?: unknown[][] };
    __augurClarityLoaded?: boolean;
  }
}

export function loadClarityAnalytics(): boolean {
  if (typeof window === "undefined") return false;
  if (window.__augurClarityLoaded) return true;
  const doc = window.document;
  if (!doc) return false;

  if (typeof window.clarity !== "function") {
    const stub = function (...args: unknown[]) {
      stub.q = stub.q || [];
      stub.q.push(args);
    } as Window["clarity"] & { q?: unknown[][] };
    window.clarity = stub;
  }

  const script = doc.createElement("script");
  script.async = true;
  script.src = "https://www.clarity.ms/tag/" + CLARITY_PROJECT_ID;
  const mount = doc.head || doc.body || doc.documentElement;
  if (!mount) return false;
  mount.appendChild(script);
  window.__augurClarityLoaded = true;
  return true;
}
