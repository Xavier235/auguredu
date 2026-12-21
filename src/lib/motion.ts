/**
 * Frame-rate independent motion maths for AugurEdu.
 *
 * Browsers call requestAnimationFrame at the display's own rate (60Hz,
 * 90Hz, 120Hz, 165Hz, 185Hz...), so decorative JS motion must integrate
 * real elapsed seconds — never a fixed step per callback. These helpers
 * clamp long gaps (hidden tab, hitch) so motion resumes gently instead
 * of jumping, and springs keep their position + velocity when a target
 * changes, so a movement can be grabbed, reversed or redirected
 * mid-flight (the Apple-like feel Debola asked for).
 *
 * Maths only: no DOM, no listeners, no loops. Callers own when a loop
 * runs and stop it at rest / off-screen / hidden.
 */

export const MAX_FRAME_DELTA_SECONDS = 0.1;

function positiveCap(value: number, fallback: number): number {
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function below(a: number, b: number): boolean {
  return b - a > 0;
}

function clampRange(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function clampFrameDeltaSeconds(
  deltaSeconds: number,
  maxDeltaSeconds: number = MAX_FRAME_DELTA_SECONDS,
): number {
  const value = Number.isFinite(deltaSeconds) ? deltaSeconds : 0;
  const cap = positiveCap(maxDeltaSeconds, MAX_FRAME_DELTA_SECONDS);
  return clampRange(value, 0, cap);
}

/** Elapsed seconds between two rAF timestamps, capped for hitches. */
export function frameDeltaSeconds(
  nowMs: number,
  lastMs: number,
  maxDeltaSeconds: number = MAX_FRAME_DELTA_SECONDS,
): number {
  return clampFrameDeltaSeconds((nowMs - lastMs) / 1000, maxDeltaSeconds);
}

/**
 * Fraction of the remaining distance covered in `deltaSeconds` for an
 * exponential approach with the given half-life. Exact for any frame
 * rate: the same total elapsed time lands on the same value.
 */
export function exponentialSmoothingAlpha(deltaSeconds: number, halfLifeSeconds: number): number {
  const dt = clampFrameDeltaSeconds(deltaSeconds);
  const halfLife = positiveCap(halfLifeSeconds, 0.1);
  if (dt === 0) return 0;
  return 1 - Math.exp(-(Math.LN2 * dt) / halfLife);
}

export function stepExponential(
  current: number,
  target: number,
  deltaSeconds: number,
  halfLifeSeconds: number,
): number {
  return current + (target - current) * exponentialSmoothingAlpha(deltaSeconds, halfLifeSeconds);
}

export interface SpringValue {
  value: number;
  /** Units per second, in the same unit as `value`. */
  velocity: number;
}

export interface SpringOptions {
  /** Spring stiffness (omega squared). Higher = snappier. Default 180. */
  stiffness?: number;
  /**
   * Damping ratio. 1 = critically damped (fast settle, no bounce);
   * lower values overshoot. Default 1.
   */
  dampingRatio?: number;
  /** Cap applied to one integration step, in seconds. */
  maxDeltaSeconds?: number;
  /** Internal substep ceiling, in seconds. Default 1/240. */
  maxStepSeconds?: number;
}

const DEFAULT_SPRING_STIFFNESS = 180;
const DEFAULT_MAX_STEP_SECONDS = 1 / 240;

/**
 * Advance a spring by real elapsed seconds using semi-implicit Euler at
 * a fixed internal substep (at most 1/240s), so the outcome depends on
 * elapsed time — not on how often the display called us back.
 */
export function stepSpring(
  current: SpringValue,
  target: number,
  deltaSeconds: number,
  options: SpringOptions = {},
): SpringValue {
  const dt = clampFrameDeltaSeconds(deltaSeconds, options.maxDeltaSeconds);
  if (
    dt === 0 ||
    !Number.isFinite(current.value) ||
    !Number.isFinite(current.velocity) ||
    !Number.isFinite(target)
  ) {
    return { value: current.value, velocity: current.velocity };
  }
  const stiffness = positiveCap(options.stiffness ?? NaN, DEFAULT_SPRING_STIFFNESS);
  const dampingRatio = Number.isFinite(options.dampingRatio) ? (options.dampingRatio as number) : 1;
  const omega = Math.sqrt(stiffness);
  const damping = 2 * dampingRatio * omega;
  const maxStep = positiveCap(options.maxStepSeconds ?? NaN, DEFAULT_MAX_STEP_SECONDS);
  const steps = Math.max(1, Math.ceil(dt / maxStep));
  const h = dt / steps;
  let value = current.value;
  let velocity = current.velocity;
  let remaining = steps;
  while (remaining > 0) {
    const acceleration = stiffness * (target - value) - damping * velocity;
    velocity += acceleration * h;
    value += velocity * h;
    remaining -= 1;
  }
  return { value, velocity };
}

export function isSpringAtRest(
  state: SpringValue,
  target: number,
  valueEpsilon: number = 0.01,
  velocityEpsilon: number = 0.01,
): boolean {
  return below(Math.abs(target - state.value), valueEpsilon) && below(Math.abs(state.velocity), velocityEpsilon);
}

/**
 * Redirect a spring to a new target without touching its current
 * position or velocity. The next step therefore continues from where
 * it is, at the speed it already has — no restart from zero.
 */
export function retargetSpring(state: SpringValue, _target: number): SpringValue {
  void _target;
  return { value: state.value, velocity: state.velocity };
}

export interface PointerSample {
  timeMs: number;
  x: number;
  y: number;
}

/**
 * Pointer velocity in px/s from recent samples (oldest to newest).
 * Returns zero when there is not enough fresh movement to measure.
 */
export function estimatePointerVelocity(
  samples: PointerSample[],
  nowMs: number,
  windowMs: number = 120,
): { x: number; y: number } {
  const fresh = samples.filter(
    (s) => Number.isFinite(s.timeMs) && Number.isFinite(s.x) && Number.isFinite(s.y) && windowMs - (nowMs - s.timeMs) >= 0,
  );
  if (fresh.length === 0 || fresh.length === 1) return { x: 0, y: 0 };
  const first = fresh[0];
  const last = fresh[fresh.length - 1];
  const dt = (last.timeMs - first.timeMs) / 1000;
  if (dt === 0 || !Number.isFinite(dt)) return { x: 0, y: 0 };
  return { x: (last.x - first.x) / dt, y: (last.y - first.y) / dt };
}

export interface TiltTarget {
  rotateX: number;
  rotateY: number;
}

export interface TiltRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Subtle card tilt from a pointer position: small angles only, so text
 * stays readable. Pointer at the right edge tilts the card toward the
 * pointer; pointer at the top edge tilts it back.
 */
export function tiltTargetFromPointer(
  clientX: number,
  clientY: number,
  rect: TiltRect,
  maxTiltDegrees: number = 6,
): TiltTarget {
  if (!rect.width || !rect.height || !Number.isFinite(rect.width) || !Number.isFinite(rect.height)) {
    return { rotateX: 0, rotateY: 0 };
  }
  const max = Number.isFinite(maxTiltDegrees) ? Math.abs(maxTiltDegrees) : 6;
  const nx = clampRange(((clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
  const ny = clampRange(((clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
  return { rotateX: -ny * max + 0, rotateY: nx * max + 0 };
}

/** Reduced-motion users get a flat card: no tilt travel at all. */
export function resolveTiltTarget(target: TiltTarget, reducedMotion: boolean): TiltTarget {
  return reducedMotion ? { rotateX: 0, rotateY: 0 } : target;
}

/** Transform-only 3D string (compositor-friendly: no layout properties). */
export function formatTiltTransform(tilt: TiltTarget, perspectivePx: number = 900): string {
  const p = positiveCap(perspectivePx, 900);
  return (
    "perspective(" + p.toFixed(0) + "px) rotateX(" + tilt.rotateX.toFixed(2) + "deg) rotateY(" +
    tilt.rotateY.toFixed(2) + "deg) translateZ(0px)"
  );
}

/** Resting pose for tilted surfaces: a small, always-visible lean so the
 * 3D depth is there at rest (Debola, 21 Dec: "I can't see any 3D effects
 * on the home screen" — the old pose was flat at rest and only tilted
 * while pressed). CSS [data-augur-tilt] mirrors this exact pose, so the
 * depth shows even before/without JS, and reduced-motion keeps a layered
 * shadow instead of any transform. */
export const RESTING_TILT: TiltTarget = { rotateX: 2.5, rotateY: -2 };

/**
 * Scroll-linked tilt: as a card travels through the viewport its lean
 * changes, so the 3D is live while simply scrolling on a phone (no press
 * or hover needed). Element near the top leans back furthest; near the
 * bottom it settles past flat. Always includes the resting lean.
 */
export function tiltTargetFromViewport(
  rect: TiltRect,
  viewportHeight: number,
  maxTiltDegrees: number = 4,
): TiltTarget {
  if (!viewportHeight || !Number.isFinite(viewportHeight) || viewportHeight <= 0) {
    return { ...RESTING_TILT };
  }
  const max = Number.isFinite(maxTiltDegrees) ? Math.abs(maxTiltDegrees) : 4;
  const centre = rect.top + rect.height / 2;
  const ny = clampRange((centre / viewportHeight) * 2 - 1, -1, 1);
  return { rotateX: RESTING_TILT.rotateX - ny * max + 0, rotateY: RESTING_TILT.rotateY + 0 };
}

export function formatTranslateTransform(x: number, y: number): string {
  return "translate3d(" + x.toFixed(2) + "px," + y.toFixed(2) + "px,0px)";
}
