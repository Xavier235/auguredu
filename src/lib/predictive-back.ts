/**
 * Phone-only predictive back for AugurEdu (Debola, 25 Dec 2026:
 * "add predictive back on phones only", follow-up to reference 77).
 *
 * In plain words: on a phone in a browser that supports page
 * transitions (Chrome on Android), going back now plays a gentle
 * slide-back page animation instead of a hard cut. On desktop,
 * tablets wider than a phone, browsers without transition support,
 * and for people who turned movement off, nothing changes — back
 * behaves exactly as before.
 *
 * Safety rules built in:
 * - Phones only: a finger (coarse) pointer AND a phone-width screen.
 *   A touchscreen laptop has a fine primary pointer, so it stays out.
 * - Reduced motion always wins: no predictive-back animation at all.
 * - Passive only: nothing here calls preventDefault() or intercepts
 *   a navigation, so back can never be trapped and routing, scroll
 *   restoration, forms, payments and sign-in are untouched.
 * - Direction comes from TanStack's own history index
 *   (resolvePredictiveBackTransitionTypes below, used by router.tsx):
 *   landing on a lower index than you left is a back move and gets
 *   the extra "augur-predictive-back-back" transition type, which
 *   styles.css slides on. This replaced sole reliance on the
 *   Navigation-API label (kept as a fallback below) after Debola
 *   reported on 25 Dec 2026 that predictive back "isn't there" on
 *   his phone: the label could clear before the router started the
 *   transition (it starts after loaders finish), and its URL stack
 *   could desync from in-app navigations. The history index cannot
 *   desync — the router itself carries it.
 * - Forward link taps keep the browser's plain cross-fade.
 *
 * Honest limit: this is the web version of predictive back. Whether
 * Chrome shows a finger-tracking preview *during* the swipe itself
 * is the browser's own UA visual transition (Chrome on Android has
 * it behind chrome://flags/#back-forward-transitions and in A/B
 * tests, not by default) — no web code can force that part. What
 * this code guarantees wherever view transitions are supported is
 * the slide-back animation as the back move completes; every other
 * phone/browser falls back to today's normal back.
 */

export const PHONE_PREDICTIVE_BACK_MAX_WIDTH_PX = 1024;

export const PREDICTIVE_BACK_TRANSITION_TYPE = "augur-predictive-back";

/**
 * Extra transition type added only for a confirmed back move, so
 * styles.css can target it directly
 * (`html:active-view-transition-type(augur-predictive-back-back)`)
 * without depending on the passive <html> label's timing.
 */
export const PREDICTIVE_BACK_DIRECTION_TYPE = "augur-predictive-back-back";

/** TanStack history stamps every entry's state with this index key. */
export const HISTORY_INDEX_STATE_KEY = "__TSR_index";

/** <html> attribute the passive traverse listener sets during a back swipe. */
export const PREDICTIVE_BACK_MARKER_ATTRIBUTE = "data-augur-predictive-back";

export interface PredictiveBackEnvironment {
  /** Primary pointer is a finger/stylus (`pointer: coarse`). */
  coarsePointer: boolean;
  /** Current viewport width in CSS pixels (0 when unknown, e.g. server). */
  viewportWidthPx: number;
  /** User asked the system/browser to reduce motion. */
  reducedMotion: boolean;
  /** Browser exposes document.startViewTransition. */
  supportsViewTransition: boolean;
}

/** Phones only: finger pointer plus a phone-width screen. */
export function isPhoneLikeViewport(
  coarsePointer: boolean,
  viewportWidthPx: number,
): boolean {
  return (
    coarsePointer === true &&
    Number.isFinite(viewportWidthPx) &&
    viewportWidthPx > 0 &&
    viewportWidthPx <= PHONE_PREDICTIVE_BACK_MAX_WIDTH_PX
  );
}

export function shouldEnablePhonePredictiveBack(
  env: PredictiveBackEnvironment,
): boolean {
  return (
    env.supportsViewTransition === true &&
    env.reducedMotion === false &&
    isPhoneLikeViewport(env.coarsePointer, env.viewportWidthPx)
  );
}

/**
 * TanStack Router `defaultViewTransition` types for this device:
 * the predictive-back type on enabled phones, otherwise false
 * (no page transition at all — today's behaviour).
 */
export function predictiveBackTransitionTypes(
  env: PredictiveBackEnvironment,
): string[] | false {
  return shouldEnablePhonePredictiveBack(env)
    ? [PREDICTIVE_BACK_TRANSITION_TYPE]
    : false;
}

export type TraverseDirection = "back" | "forward" | "unknown";

/** The TanStack history index stamped on a location state, if any. */
export function historyIndexOfState(state: unknown): number | null {
  if (!state || typeof state !== "object") return null;
  const value = (state as Record<string, unknown>)[HISTORY_INDEX_STATE_KEY];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * Back when the destination entry sits earlier in the router's own
 * history than the entry being left, forward when later, unknown
 * when either index is missing (e.g. states from outside the router).
 */
export function inferDirectionFromHistoryIndices(
  fromState: unknown,
  toState: unknown,
): TraverseDirection {
  const fromIndex = historyIndexOfState(fromState);
  const toIndex = historyIndexOfState(toState);
  if (fromIndex === null || toIndex === null || fromIndex === toIndex) {
    return "unknown";
  }
  return toIndex < fromIndex ? "back" : "forward";
}

export interface PredictiveBackChangeInfo {
  /** Router says the path changed (hash/search-only moves: no transition). */
  pathChanged: boolean;
  fromState?: unknown;
  toState?: unknown;
}

/**
 * Transition types for one router navigation on this device:
 * false (no view transition) off phones / without path change /
 * reduced motion; the base type for ordinary moves (plain
 * cross-fade, as before); base + direction type for a confirmed
 * back move (the slide in styles.css).
 */
export function resolvePredictiveBackTransitionTypes(
  env: PredictiveBackEnvironment,
  change: PredictiveBackChangeInfo,
): string[] | false {
  if (!change.pathChanged) return false;
  if (!shouldEnablePhonePredictiveBack(env)) return false;
  return inferDirectionFromHistoryIndices(change.fromState, change.toState) ===
    "back"
    ? [PREDICTIVE_BACK_TRANSITION_TYPE, PREDICTIVE_BACK_DIRECTION_TYPE]
    : [PREDICTIVE_BACK_TRANSITION_TYPE];
}

/**
 * Is `destinationUrl` earlier or later than `currentUrl` in the
 * in-app history stack? Pure maths over the known stack; anything
 * unrecognised (new page, repeated page, missing current) is
 * "unknown" so callers fall back to normal navigation.
 */
export function inferTraverseDirection(
  stack: readonly string[],
  currentUrl: string,
  destinationUrl: string,
): TraverseDirection {
  if (!currentUrl || !destinationUrl || currentUrl === destinationUrl) {
    return "unknown";
  }
  const currentIndex = stack.lastIndexOf(currentUrl);
  const destinationIndex = stack.lastIndexOf(destinationUrl);
  if (currentIndex < 0 || destinationIndex < 0) return "unknown";
  if (destinationIndex < currentIndex) return "back";
  if (destinationIndex > currentIndex) return "forward";
  return "unknown";
}

/** Read the live browser facts. Safe on the server: everything false/0. */
export function detectPredictiveBackEnvironment(): PredictiveBackEnvironment {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return {
      coarsePointer: false,
      viewportWidthPx: 0,
      reducedMotion: true,
      supportsViewTransition: false,
    };
  }
  let coarsePointer = false;
  let reducedMotion = true;
  try {
    coarsePointer = window.matchMedia("(pointer: coarse)").matches;
    reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
  } catch {
    coarsePointer = false;
    reducedMotion = true;
  }
  let supportsViewTransition = false;
  try {
    supportsViewTransition =
      typeof (document as Document & { startViewTransition?: unknown })
        .startViewTransition === "function";
  } catch {
    supportsViewTransition = false;
  }
  return {
    coarsePointer,
    viewportWidthPx: window.innerWidth,
    reducedMotion,
    supportsViewTransition,
  };
}

interface NavigationEntryLike {
  url?: string;
}

interface NavigationEventLike extends Event {
  navigationType?: string;
  destination?: NavigationEntryLike;
  currentEntry?: NavigationEntryLike;
}

interface NavigationLike {
  currentEntry?: NavigationEntryLike | null;
  addEventListener: (
    type: string,
    listener: (event: NavigationEventLike) => void,
  ) => void;
  removeEventListener: (
    type: string,
    listener: (event: NavigationEventLike) => void,
  ) => void;
}

function getNavigation(): NavigationLike | null {
  try {
    const nav = (window as unknown as { navigation?: unknown }).navigation;
    if (
      nav &&
      typeof (nav as NavigationLike).addEventListener === "function" &&
      typeof (nav as NavigationLike).removeEventListener === "function"
    ) {
      return nav as NavigationLike;
    }
  } catch {
    return null;
  }
  return null;
}

// Failsafe only: the router starts its view transition after route
// loaders finish, which can take well over the old 600ms — clearing
// the label that early lost the slide on slow loads. The label is
// cleared on the next push/replace/forward navigate anyway, so a
// long failsafe cannot leak onto an unrelated move.
const MARKER_CLEAR_AFTER_MS = 15000;

/**
 * Passive phone-only traverse marker (see safety rules above).
 * Maintains a small in-app URL stack from navigate events so a real
 * browser back swipe can be labelled "back" on <html> for styles.css.
 * Returns a cleanup function, or null when predictive back is off
 * here (desktop, tablet, reduced motion, no Navigation API, SSR).
 * Never prevents, intercepts or delays any navigation.
 */
export function installPhonePredictiveBackMarker(): (() => void) | null {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return null;
  }
  if (!shouldEnablePhonePredictiveBack(detectPredictiveBackEnvironment())) {
    return null;
  }
  const nav = getNavigation();
  if (!nav) return null;

  const root = document.documentElement;
  let stack: string[] = [window.location.href];
  let clearTimer: number | null = null;

  const clearMarker = () => {
    if (clearTimer !== null) {
      window.clearTimeout(clearTimer);
      clearTimer = null;
    }
    root.removeAttribute(PREDICTIVE_BACK_MARKER_ATTRIBUTE);
  };

  const currentUrlOf = (event: NavigationEventLike): string =>
    event.currentEntry?.url ??
    nav.currentEntry?.url ??
    stack[stack.length - 1] ??
    window.location.href;

  const onNavigate = (event: NavigationEventLike) => {
    try {
      const destinationUrl = event.destination?.url;
      if (!destinationUrl) return;
      const currentUrl = currentUrlOf(event);
      const currentIndex = stack.lastIndexOf(currentUrl);

      if (event.navigationType === "push") {
        stack =
          currentIndex >= 0
            ? [...stack.slice(0, currentIndex + 1), destinationUrl]
            : [...stack, destinationUrl];
        clearMarker();
        return;
      }
      if (event.navigationType === "replace") {
        if (currentIndex >= 0) {
          stack = stack.map((url, i) => (i === currentIndex ? destinationUrl : url));
        } else {
          stack = [...stack, destinationUrl];
        }
        clearMarker();
        return;
      }
      if (event.navigationType === "traverse") {
        const direction = inferTraverseDirection(stack, currentUrl, destinationUrl);
        if (direction === "unknown") {
          // A back/forward we cannot place: remember the page, label
          // nothing, and let the browser/router behave normally.
          stack =
            currentIndex >= 0
              ? [...stack.slice(0, currentIndex + 1), destinationUrl]
              : [currentUrl, destinationUrl];
          clearMarker();
          return;
        }
        if (direction === "back") {
          root.setAttribute(PREDICTIVE_BACK_MARKER_ATTRIBUTE, "back");
          if (clearTimer !== null) window.clearTimeout(clearTimer);
          clearTimer = window.setTimeout(clearMarker, MARKER_CLEAR_AFTER_MS);
        } else {
          clearMarker();
        }
      }
    } catch {
      // Labelling is best-effort only; navigation is never affected.
      clearMarker();
    }
  };

  try {
    nav.addEventListener("navigate", onNavigate);
  } catch {
    return null;
  }

  return () => {
    try {
      nav.removeEventListener("navigate", onNavigate);
    } catch {
      // already gone — nothing to clean up
    }
    clearMarker();
  };
}
