import { describe, expect, it } from "vitest";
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
