import { describe, expect, it } from "vitest";
import {
  PREDICTIVE_BACK_TRANSITION_TYPE,
  PHONE_PREDICTIVE_BACK_MAX_WIDTH_PX,
  inferTraverseDirection,
  isPhoneLikeViewport,
  predictiveBackTransitionTypes,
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
