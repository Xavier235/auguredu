import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  MAX_FRAME_DELTA_SECONDS,
  clampFrameDeltaSeconds,
  estimatePointerVelocity,
  exponentialSmoothingAlpha,
  formatTiltTransform,
  formatTranslateTransform,
  frameDeltaSeconds,
  isSpringAtRest,
  resolveTiltTarget,
  retargetSpring,
  stepExponential,
  stepSpring,
  tiltTargetFromPointer,
  tiltTargetFromViewport,
  tiltLightState,
  formatTiltShadow,
  tiltLightCssVars,
  tabShadowState,
  formatTabShadow,
  STATIC_TAB_SHADOW,
  RESTING_TILT,
  type PointerSample,
  type SpringValue,
} from "./motion";

// Every refresh rate a phone can plausibly run. The same real elapsed
// time must land on (nearly) the same animated value at each one: a
// 60Hz phone and a 185Hz phone should not show different speeds.
const RATES = [60, 90, 120, 165, 185];

function simulateExponential(fps: number, totalSeconds: number, halfLife: number): number {
  let value = 0;
  const steps = Math.round(fps * totalSeconds);
  const dt = 1 / fps;
  Array.from({ length: steps }).forEach(() => {
    value = stepExponential(value, 100, dt, halfLife);
  });
  return value;
}

function simulateSpring(
  fps: number,
  totalSeconds: number,
  start: SpringValue,
  target: number,
  dampingRatio: number,
): { value: number; velocity: number; max: number } {
  let state: SpringValue = { value: start.value, velocity: start.velocity };
  let max = state.value;
  const steps = Math.round(fps * totalSeconds);
  const dt = 1 / fps;
  Array.from({ length: steps }).forEach(() => {
    state = stepSpring(state, target, dt, { stiffness: 180, dampingRatio });
    max = Math.max(max, state.value);
  });
  return { value: state.value, velocity: state.velocity, max };
}

describe("frame-rate independence", () => {
  it("lands exponential motion on the same value at 60/90/120/165/185 fps", () => {
    const analytic = 100 * (1 - Math.exp(-(Math.LN2 * 0.6) / 0.12));
    RATES.forEach((fps) => {
      expect(simulateExponential(fps, 0.6, 0.12)).toBeCloseTo(analytic, 5);
    });
  });

  it("lands spring motion on nearly the same value and speed at every rate", () => {
    const results = RATES.map((fps) =>
      simulateSpring(fps, 0.8, { value: 0, velocity: 0 }, 10, 1),
    );
    const values = results.map((r) => r.value);
    const velocities = results.map((r) => Math.abs(r.velocity));
    const valueSpread = Math.max(...values) - Math.min(...values);
    const velocitySpread = Math.max(...velocities) - Math.min(...velocities);
    expect(valueSpread).toBeLessThan(0.08);
    expect(velocitySpread).toBeLessThan(1.5);
    values.forEach((v) => {
      expect(v).toBeGreaterThan(9.8);
      expect(v).toBeLessThanOrEqual(10.05);
    });
  });

  it("critically damped spring settles without overshoot at every rate", () => {
    RATES.forEach((fps) => {
      const settled = simulateSpring(fps, 2, { value: 0, velocity: 0 }, 10, 1);
      expect(settled.value).toBeCloseTo(10, 1);
      expect(settled.max).toBeLessThanOrEqual(10.05);
    });
  });

  it("under-damped spring still overshoots, so damping ratio is really honoured", () => {
    const bouncy = simulateSpring(60, 1, { value: 0, velocity: 0 }, 10, 0.3);
    expect(bouncy.max).toBeGreaterThan(11);
  });
});

describe("long-gap cap (hidden tab / hitch)", () => {
  it("caps a 5 second gap to the shared maximum delta", () => {
    expect(clampFrameDeltaSeconds(5)).toBe(MAX_FRAME_DELTA_SECONDS);
    expect(frameDeltaSeconds(6000, 1000)).toBe(MAX_FRAME_DELTA_SECONDS);
  });

  it("treats a long gap exactly like one capped step for spring and exponential", () => {
    const start: SpringValue = { value: 2, velocity: 12 };
    expect(stepSpring(start, 9, 5)).toEqual(stepSpring(start, 9, MAX_FRAME_DELTA_SECONDS));
    expect(stepExponential(2, 9, 5, 0.12)).toBe(stepExponential(2, 9, MAX_FRAME_DELTA_SECONDS, 0.12));
  });

  it("turns negative and NaN gaps into zero progress, never backwards", () => {
    expect(clampFrameDeltaSeconds(-0.5)).toBe(0);
    expect(clampFrameDeltaSeconds(Number.NaN)).toBe(0);
    expect(frameDeltaSeconds(900, 1000)).toBe(0);
    expect(stepSpring({ value: 3, velocity: 4 }, 9, -1)).toEqual({ value: 3, velocity: 4 });
  });

  it("keeps a normal 60Hz frame delta untouched", () => {
    expect(frameDeltaSeconds(1016.7, 1000)).toBeCloseTo(0.0167, 4);
    expect(exponentialSmoothingAlpha(0, 0.12)).toBe(0);
  });
});

describe("interrupt and redirect", () => {
  it("keeps position and velocity when the target changes mid-flight", () => {
    const flying: SpringValue = { value: 2, velocity: 30 };
    const redirected = retargetSpring(flying, -5);
    expect(redirected).toEqual({ value: 2, velocity: 30 });
  });

  it("keeps moving the old way for a beat after a reversal redirect", () => {
    const flying: SpringValue = { value: 2, velocity: 30 };
    const after = stepSpring(retargetSpring(flying, -5), -5, 1 / 120);
    expect(after.value).toBeGreaterThan(2);
    expect(after.velocity).toBeGreaterThan(5);
  });

  it("redirected motion differs from a restarted-from-zero spring", () => {
    const flying: SpringValue = { value: 2, velocity: 30 };
    const kept = stepSpring(retargetSpring(flying, -5), -5, 1 / 60);
    const restarted = stepSpring({ value: 2, velocity: 0 }, -5, 1 / 60);
    expect(kept.velocity).toBeGreaterThan(restarted.velocity + 1);
  });

  it("still settles at the new target after a redirect", () => {
    let state: SpringValue = { value: 2, velocity: 30 };
    state = retargetSpring(state, -5);
    Array.from({ length: 240 }).forEach(() => {
      state = stepSpring(state, -5, 1 / 60);
    });
    expect(state.value).toBeCloseTo(-5, 1);
    expect(isSpringAtRest(state, -5)).toBe(true);
  });
});

describe("pointer velocity", () => {
  const samples: PointerSample[] = [
    { timeMs: 0, x: 0, y: 0 },
    { timeMs: 50, x: 30, y: 40 },
    { timeMs: 100, x: 90, y: 110 },
  ];

  it("measures px per second inside the recent window", () => {
    const vel = estimatePointerVelocity(samples, 100, 120);
    expect(vel.x).toBeCloseTo(900, 3);
    expect(vel.y).toBeCloseTo(1100, 3);
  });

  it("ignores stale samples outside the window", () => {
    const withOld: PointerSample[] = [{ timeMs: 0, x: 0, y: 0 }, ...samples];
    const vel = estimatePointerVelocity(withOld, 220, 120);
    // Only the t=100 sample is fresh at t=220, so speed reads as zero.
    expect(vel).toEqual({ x: 0, y: 0 });
  });

  it("returns zero for empty or single samples", () => {
    expect(estimatePointerVelocity([], 100)).toEqual({ x: 0, y: 0 });
    expect(estimatePointerVelocity(samples.slice(0, 1), 100)).toEqual({ x: 0, y: 0 });
  });
});

describe("resting and scroll-linked tilt (home 3D visibility, 21 Dec)", () => {
  it("resting pose is a visible lean, never flat", () => {
    expect(RESTING_TILT.rotateX).not.toBe(0);
    expect(RESTING_TILT.rotateY).not.toBe(0);
    expect(Math.abs(RESTING_TILT.rotateX)).toBeLessThanOrEqual(4);
    expect(Math.abs(RESTING_TILT.rotateY)).toBeLessThanOrEqual(4);
  });

  it("scroll tilt changes as the card moves through the viewport", () => {
    const top = tiltTargetFromViewport({ left: 0, top: 0, width: 100, height: 100 }, 800, 4);
    const mid = tiltTargetFromViewport({ left: 0, top: 350, width: 100, height: 100 }, 800, 4);
    const bot = tiltTargetFromViewport({ left: 0, top: 700, width: 100, height: 100 }, 800, 4);
    expect(top.rotateX).toBeGreaterThan(mid.rotateX);
    expect(mid.rotateX).toBeGreaterThan(bot.rotateX);
    expect(top.rotateY).toBe(RESTING_TILT.rotateY);
  });

  it("scroll tilt clamps far off-screen and falls back to resting on bad viewport", () => {
    expect(tiltTargetFromViewport({ left: 0, top: -9999, width: 10, height: 10 }, 800, 4).rotateX).toBeCloseTo(RESTING_TILT.rotateX + 4);
    expect(tiltTargetFromViewport({ left: 0, top: 0, width: 10, height: 10 }, 0)).toEqual(RESTING_TILT);
    expect(tiltTargetFromViewport({ left: 0, top: 0, width: 10, height: 10 }, Number.NaN)).toEqual(RESTING_TILT);
  });

  it("a stronger touch tilt stays clamped to its max", () => {
    expect(tiltTargetFromPointer(300, 100, { left: 100, top: 50, width: 200, height: 100 }, 9)).toEqual({ rotateX: 0, rotateY: 9 });
  });
});

describe("tilt targets and reduced motion", () => {
  const rect = { left: 100, top: 50, width: 200, height: 100 };

  it("is flat at the centre and tilts toward the pointer at the edges", () => {
    expect(tiltTargetFromPointer(200, 100, rect, 6)).toEqual({ rotateX: 0, rotateY: 0 });
    expect(tiltTargetFromPointer(300, 100, rect, 6)).toEqual({ rotateX: 0, rotateY: 6 });
    expect(tiltTargetFromPointer(200, 50, rect, 6)).toEqual({ rotateX: 6, rotateY: 0 });
    expect(tiltTargetFromPointer(200, 150, rect, 6)).toEqual({ rotateX: -6, rotateY: 0 });
  });

  it("clamps pointers outside the card and honours a smaller max angle", () => {
    expect(tiltTargetFromPointer(1000, -500, rect, 6)).toEqual({ rotateX: 6, rotateY: 6 });
    expect(tiltTargetFromPointer(300, 100, rect, 3)).toEqual({ rotateX: 0, rotateY: 3 });
  });

  it("returns flat for a degenerate rect", () => {
    expect(tiltTargetFromPointer(10, 10, { left: 0, top: 0, width: 0, height: 100 })).toEqual({
      rotateX: 0,
      rotateY: 0,
    });
  });

  it("forces a flat card for reduced motion and passes motion through otherwise", () => {
    const target = { rotateX: 4, rotateY: -3 };
    expect(resolveTiltTarget(target, true)).toEqual({ rotateX: 0, rotateY: 0 });
    expect(resolveTiltTarget(target, false)).toEqual(target);
  });

  it("formats transform-only strings with no layout properties", () => {
    const tilt = formatTiltTransform({ rotateX: 1.234, rotateY: -2.345 });
    expect(tilt).toBe("perspective(900px) rotateX(1.23deg) rotateY(-2.35deg) translateZ(0px)");
    expect(tilt).not.toContain("width(");
    expect(tilt).not.toContain("height(");
    expect(formatTranslateTransform(1.236, -4.5)).toBe("translate3d(1.24px,-4.50px,0px)");
  });
});

describe("G2 cast shadow + lighting track the tilt (21 Dec)", () => {
  it("at rest the card already casts a layered shadow and holds a sheen", () => {
    const s = tiltLightState(RESTING_TILT);
    expect(s.shadowY).toBeGreaterThan(10);
    expect(s.ambientBlur).toBeGreaterThan(20);
    expect(s.sheenOpacity).toBeGreaterThan(0.12);
    // Even a perfectly flat call (reduced-motion pose) keeps static depth.
    const flat = tiltLightState({ rotateX: 0, rotateY: 0 });
    expect(flat.shadowY).toBeGreaterThan(0);
    expect(flat.sheenOpacity).toBeGreaterThan(0);
  });

  it("shadow slides opposite the turn and sharpens as the turn grows", () => {
    const left = tiltLightState({ rotateX: 0, rotateY: -10 });
    const right = tiltLightState({ rotateX: 0, rotateY: 10 });
    expect(right.shadowX).toBeLessThan(left.shadowX);
    expect(right.ambientBlur).toBeGreaterThanOrEqual(left.ambientBlur);
    const tipped = tiltLightState({ rotateX: 10, rotateY: 0 });
    const level = tiltLightState({ rotateX: 0, rotateY: 0 });
    expect(tipped.shadowY).toBeGreaterThan(level.shadowY);
  });

  it("sheen sweeps across the face with the turn, clamped on wild tilts", () => {
    const a = tiltLightState({ rotateX: -10, rotateY: -10 });
    const b = tiltLightState({ rotateX: 10, rotateY: 10 });
    expect(b.sheenX).toBeGreaterThan(a.sheenX);
    expect(a.sheenY).toBeGreaterThan(b.sheenY);
    const wild = tiltLightState({ rotateX: 999, rotateY: -999 });
    expect(Math.abs(wild.shadowX)).toBeLessThanOrEqual(16);
    expect(wild.sheenX).toBeGreaterThanOrEqual(20);
    expect(wild.sheenX).toBeLessThanOrEqual(74);
    expect(wild.sheenY).toBeGreaterThanOrEqual(14);
    expect(wild.sheenOpacity).toBeLessThanOrEqual(0.28);
  });

  it("formats a two-layer cast shadow plus rim light, and it changes with tilt", () => {
    const still = formatTiltShadow(tiltLightState(RESTING_TILT));
    const turned = formatTiltShadow(tiltLightState({ rotateX: -8, rotateY: 9 }));
    expect(still).not.toBe(turned);
    expect(still).toContain("inset 0 1px 0");
    expect(still.split(",").length).toBeGreaterThanOrEqual(3);
  });

  it("emits the CSS vars the shadow/sheen paint from", () => {
    const vars = tiltLightCssVars({ rotateX: 3, rotateY: -5 });
    expect(vars["--augur-shadow-x"]).toMatch(/px$/);
    expect(vars["--augur-sheen-x"]).toMatch(/%$/);
    expect(vars["--augur-sheen-y"]).toMatch(/%$/);
    expect(Number(vars["--augur-contact-opacity"])).toBeGreaterThan(0);
  });

  it("under-damped physics springs overshoot then settle at every rate", () => {
    RATES.forEach((fps) => {
      const r = simulateSpring(fps, 2.5, { value: 0, velocity: 0 }, 10, 0.72);
      expect(r.max).toBeGreaterThan(10.15);
      expect(Math.abs(r.value - 10)).toBeLessThan(0.6);
    });
  });

  it("includes a gentle rotateZ only when asked, default string unchanged", () => {
    expect(formatTiltTransform({ rotateX: 0, rotateY: 0, rotateZ: 2 })).toContain("rotateZ(2.00deg)");
    expect(formatTiltTransform({ rotateX: 0, rotateY: 0 })).not.toContain("rotateZ");
  });
});

describe("menu tab shadows: each popping tab casts its own (21 Dec)", () => {
  it("popped/active tab shadow is deeper and softer than resting", () => {
    const rest = tabShadowState(0);
    const popped = tabShadowState(1);
    expect(popped.offsetY).toBeGreaterThan(rest.offsetY);
    expect(popped.blur).toBeGreaterThan(rest.blur);
    expect(popped.opacity).toBeGreaterThan(rest.opacity);
    const half = tabShadowState(0.5);
    expect(half.offsetY).toBeGreaterThan(rest.offsetY);
    expect(half.offsetY).toBeLessThan(popped.offsetY);
  });

  it("pressing a popped tab tightens its shadow as it settles", () => {
    const popped = tabShadowState(1);
    const pressed = tabShadowState(1, true);
    expect(pressed.offsetY).toBeLessThan(popped.offsetY);
    expect(pressed.blur).toBeLessThan(popped.blur);
    expect(pressed.offsetY).toBeGreaterThan(0);
  });

  it("clamps wild, negative and non-finite pop values", () => {
    expect(tabShadowState(999)).toEqual(tabShadowState(1));
    expect(tabShadowState(-5)).toEqual(tabShadowState(0));
    expect(tabShadowState(Number.NaN)).toEqual(tabShadowState(0));
  });

  it("formats a cast shadow with rim light that changes with pop", () => {
    const rest = formatTabShadow(tabShadowState(0));
    const popped = formatTabShadow(tabShadowState(1));
    expect(rest).not.toBe(popped);
    expect(popped).toContain("inset 0 1px 0");
    expect(popped).toContain("rgb(15 10 40 /");
  });

  it("reduced-motion static tab shadow is a calm in-between value", () => {
    expect(STATIC_TAB_SHADOW.opacity).toBeGreaterThan(tabShadowState(0).opacity);
    expect(STATIC_TAB_SHADOW.opacity).toBeLessThan(tabShadowState(1).opacity);
    expect(formatTabShadow(STATIC_TAB_SHADOW)).toContain("inset 0 1px 0");
  });
});

describe("calmer home caps (21 Dec: lay low on the effects, not too much)", () => {
  it("resting lean is calm but still clearly there, never flat", () => {
    expect(Math.abs(RESTING_TILT.rotateX)).toBeGreaterThan(0);
    expect(Math.abs(RESTING_TILT.rotateY)).toBeGreaterThan(0);
    expect(Math.abs(RESTING_TILT.rotateX)).toBeLessThanOrEqual(2);
    expect(Math.abs(RESTING_TILT.rotateY)).toBeLessThanOrEqual(1.5);
    const s = tiltLightState(RESTING_TILT);
    expect(s.shadowY).toBeGreaterThan(0);
    expect(s.shadowY).toBeLessThanOrEqual(14);
    expect(s.ambientBlur).toBeLessThanOrEqual(26);
    expect(s.ambientOpacity).toBeLessThanOrEqual(0.24);
    expect(s.sheenOpacity).toBeLessThanOrEqual(0.22);
  });

  it("pointer and scroll caps are the calmer values by default", () => {
    // No explicit cap argument: the default pointer cap is 6deg.
    expect(tiltTargetFromPointer(300, 100, { left: 100, top: 50, width: 200, height: 100 })).toEqual({
      rotateX: 0,
      rotateY: 6,
    });
    // Default scroll-linked travel is 2.5deg around the resting lean.
    const top = tiltTargetFromViewport({ left: 0, top: 0, width: 100, height: 100 }, 800);
    expect(top.rotateX).toBeLessThanOrEqual(RESTING_TILT.rotateX + 2.5);
    expect(top.rotateX).toBeGreaterThan(RESTING_TILT.rotateX);
  });

  it("popped menu tab shadow stays softer than the old G2 values", () => {
    const popped = tabShadowState(1);
    expect(popped.opacity).toBeLessThanOrEqual(0.22);
    expect(popped.blur).toBeLessThanOrEqual(16);
    expect(popped.offsetY).toBeLessThanOrEqual(6);
    expect(tabShadowState(0).opacity).toBeLessThanOrEqual(0.1);
  });

  it("poppy-fx paints the calmer caps, not the old stronger ones", () => {
    const src = readFileSync(new URL("../components/poppy-fx.tsx", import.meta.url), "utf8");
    expect(src).toContain("rect, 6)");
    expect(src).toContain("window.innerHeight, 2.5)");
    expect(src).not.toContain("rect, 11)");
    expect(src).not.toContain("window.innerHeight, 5)");
  });
});
