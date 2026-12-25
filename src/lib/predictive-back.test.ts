import { describe, expect, it } from "vitest";
import {
  HISTORY_INDEX_STATE_KEY,
  PREDICTIVE_BACK_DIRECTION_TYPE,
  PREDICTIVE_BACK_TRANSITION_TYPE,
  PHONE_PREDICTIVE_BACK_MAX_WIDTH_PX,
  inferDirectionFromHistoryIndices,
  inferTraverseDirection,
  isPhoneLikeViewport,
  predictiveBackTransitionTypes,
  resolvePredictiveBackTransitionTypes,
  shouldEnablePhonePredictiveBack,
  type PredictiveBackEnvironment,
} from "./predictive-back";

const phoneChrome: PredictiveBackEnvironment = {
  coarsePointer: true,
  viewportWidthPx: 412,
  reducedMotion: false,
  supportsViewTransition: true,
};

describe("phone-only gate (Debola: predictive back on phones only)", () => {
  it("enables on a phone-width finger-pointer screen with transition support", () => {
    expect(isPhoneLikeViewport(true, 412)).toBe(true);
    expect(isPhoneLikeViewport(true, PHONE_PREDICTIVE_BACK_MAX_WIDTH_PX)).toBe(true);
    expect(shouldEnablePhonePredictiveBack(phoneChrome)).toBe(true);
    expect(predictiveBackTransitionTypes(phoneChrome)).toEqual([
      PREDICTIVE_BACK_TRANSITION_TYPE,
    ]);
  });

  it("stays off on desktop (fine pointer, wide screen)", () => {
    const desktop = { ...phoneChrome, coarsePointer: false, viewportWidthPx: 1440 };
    expect(shouldEnablePhonePredictiveBack(desktop)).toBe(false);
    expect(predictiveBackTransitionTypes(desktop)).toBe(false);
  });

  it("stays off on a wide tablet and on a narrow non-touch window", () => {
    expect(isPhoneLikeViewport(true, 1280)).toBe(false);
    expect(isPhoneLikeViewport(false, 390)).toBe(false);
    expect(shouldEnablePhonePredictiveBack({ ...phoneChrome, viewportWidthPx: 1280 })).toBe(false);
  });

  it("stays off when the user turned movement off (reduced motion wins)", () => {
    expect(shouldEnablePhonePredictiveBack({ ...phoneChrome, reducedMotion: true })).toBe(false);
    expect(predictiveBackTransitionTypes({ ...phoneChrome, reducedMotion: true })).toBe(false);
  });

  it("stays off without view-transition support — normal back still works", () => {
    expect(
      shouldEnablePhonePredictiveBack({ ...phoneChrome, supportsViewTransition: false }),
    ).toBe(false);
  });

  it("treats unknown/server facts (zero width) as off, never on", () => {
    expect(isPhoneLikeViewport(true, 0)).toBe(false);
    expect(isPhoneLikeViewport(true, Number.NaN)).toBe(false);
    expect(shouldEnablePhonePredictiveBack({ ...phoneChrome, viewportWidthPx: 0 })).toBe(false);
  });
});

describe("history-index direction (primary signal, 25 Dec 2026 fix)", () => {
  const stateAt = (index: number) => ({ [HISTORY_INDEX_STATE_KEY]: index });

  it("reads TanStack's stamped index and calls a lower index back", () => {
    expect(inferDirectionFromHistoryIndices(stateAt(2), stateAt(1))).toBe("back");
    expect(inferDirectionFromHistoryIndices(stateAt(1), stateAt(2))).toBe("forward");
    expect(inferDirectionFromHistoryIndices(stateAt(1), stateAt(1))).toBe("unknown");
    expect(inferDirectionFromHistoryIndices(undefined, stateAt(1))).toBe("unknown");
    expect(inferDirectionFromHistoryIndices(stateAt(1), null)).toBe("unknown");
    expect(
      inferDirectionFromHistoryIndices({ [HISTORY_INDEX_STATE_KEY]: "1" }, stateAt(0)),
    ).toBe("unknown");
  });

  it("adds the slide-back type only for a confirmed back move on a phone", () => {
    expect(
      resolvePredictiveBackTransitionTypes(phoneChrome, {
        pathChanged: true,
        fromState: stateAt(3),
        toState: stateAt(2),
      }),
    ).toEqual([PREDICTIVE_BACK_TRANSITION_TYPE, PREDICTIVE_BACK_DIRECTION_TYPE]);
    // Forward tap and unplaced moves keep the plain cross-fade type.
    expect(
      resolvePredictiveBackTransitionTypes(phoneChrome, {
        pathChanged: true,
        fromState: stateAt(1),
        toState: stateAt(2),
      }),
    ).toEqual([PREDICTIVE_BACK_TRANSITION_TYPE]);
    expect(
      resolvePredictiveBackTransitionTypes(phoneChrome, {
        pathChanged: true,
        fromState: undefined,
        toState: undefined,
      }),
    ).toEqual([PREDICTIVE_BACK_TRANSITION_TYPE]);
  });

  it("never runs a transition without a path change, on desktop, or reduced-motion", () => {
    const back = { pathChanged: true, fromState: stateAt(2), toState: stateAt(1) };
    expect(resolvePredictiveBackTransitionTypes(phoneChrome, { ...back, pathChanged: false })).toBe(false);
    expect(
      resolvePredictiveBackTransitionTypes(
        { ...phoneChrome, coarsePointer: false, viewportWidthPx: 1440 },
        back,
      ),
    ).toBe(false);
    expect(
      resolvePredictiveBackTransitionTypes({ ...phoneChrome, reducedMotion: true }, back),
    ).toBe(false);
  });
});

describe("traverse direction for the back label", () => {
  const stack = [
    "https://auguredu.com.ng/",
    "https://auguredu.com.ng/predictor",
    "https://auguredu.com.ng/cgpa",
  ];

  it("calls an earlier page in the stack a back swipe", () => {
    expect(
      inferTraverseDirection(stack, stack[2], stack[1]),
    ).toBe("back");
    expect(inferTraverseDirection(stack, stack[1], stack[0])).toBe("back");
  });

  it("calls a later retained page a forward swipe", () => {
    expect(
      inferTraverseDirection(stack, stack[0], stack[2]),
    ).toBe("forward");
  });

  it("falls back to unknown for new, same, or unplaced pages", () => {
    expect(inferTraverseDirection(stack, stack[2], "https://auguredu.com.ng/help")).toBe("unknown");
    expect(inferTraverseDirection(stack, stack[1], stack[1])).toBe("unknown");
    expect(inferTraverseDirection(stack, "https://auguredu.com.ng/gone", stack[0])).toBe("unknown");
    expect(inferTraverseDirection([], stack[1], stack[0])).toBe("unknown");
    expect(inferTraverseDirection(stack, "", stack[0])).toBe("unknown");
  });
});
