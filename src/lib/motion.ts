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
  /** Optional gentle Z roll (deg). Only home 3D surfaces use it. */
  rotateZ?: number;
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
  const rz = tilt.rotateZ !== undefined && Number.isFinite(tilt.rotateZ) ? tilt.rotateZ : 0;
  const zPart = rz !== 0 ? " rotateZ(" + rz.toFixed(2) + "deg)" : "";
  return (
    "perspective(" + p.toFixed(0) + "px) rotateX(" + tilt.rotateX.toFixed(2) + "deg) rotateY(" +
    tilt.rotateY.toFixed(2) + "deg)" + zPart + " translateZ(0px)"
  );
}

/** Resting pose for tilted surfaces: a small, always-visible lean so the
 * 3D depth is there at rest (Debola, 21 Dec: "I can't see any 3D effects
 * on the home screen" — the old pose was flat at rest and only tilted
 * while pressed). CSS [data-augur-tilt] mirrors this exact pose, so the
 * depth shows even before/without JS, and reduced-motion keeps a layered
 * shadow instead of any transform. */
// Calmer 21 Dec (Debola: "lay low on the effects on the home screen,
// not too much"): resting lean roughly halved from 2.5/-2deg so depth
// is still clearly there at rest but sits quiet. CSS mirrors this.
export const RESTING_TILT: TiltTarget = { rotateX: 1.8, rotateY: -1.2 };

/**
 * Scroll-linked tilt: as a card travels through the viewport its lean
 * changes, so the 3D is live while simply scrolling on a phone (no press
 * or hover needed). Element near the top leans back furthest; near the
 * bottom it settles past flat. Always includes the resting lean.
 */
export function tiltTargetFromViewport(
  rect: TiltRect,
  viewportHeight: number,
  maxTiltDegrees: number = 2.5,
): TiltTarget {
  if (!viewportHeight || !Number.isFinite(viewportHeight) || viewportHeight <= 0) {
    return { ...RESTING_TILT };
  }
  const max = Number.isFinite(maxTiltDegrees) ? Math.abs(maxTiltDegrees) : 2.5;
  const centre = rect.top + rect.height / 2;
  const ny = clampRange((centre / viewportHeight) * 2 - 1, -1, 1);
  return { rotateX: RESTING_TILT.rotateX - ny * max + 0, rotateY: RESTING_TILT.rotateY + 0 };
}

export function formatTranslateTransform(x: number, y: number): string {
  return "translate3d(" + x.toFixed(2) + "px," + y.toFixed(2) + "px,0px)";
}

/**
 * G2 (21 Dec, Debola: "let it cast its own shadows. Give it physics,
 * lighting, rotations — everything"): lighting/shadow state derived
 * from the same tilt the springs paint, so the cast shadow and the
 * moving sheen physically track the card's rotation. Pure maths:
 * callers feed the returned values into CSS vars / box-shadow.
 *
 * Fixed light from above-left: when the card turns one way the cast
 * shadow slides the opposite way and sharpens; the specular sheen
 * sweeps across the face with the turn. Everything clamps, so even a
 * wild pointer can never fling the shadow or sheen off the card.
 */
export interface TiltLightState {
  /** Cast-shadow offset x (px): grows opposite to rotateY. */
  shadowX: number;
  /** Cast-shadow offset y (px): base hang below the card, grows with rotateX. */
  shadowY: number;
  contactBlur: number;
  ambientBlur: number;
  contactOpacity: number;
  ambientOpacity: number;
  /** Sheen centre position on the face, percent. */
  sheenX: number;
  sheenY: number;
  sheenOpacity: number;
}

export function tiltLightState(tilt: TiltTarget): TiltLightState {
  const rx = Number.isFinite(tilt.rotateX) ? clampRange(tilt.rotateX, -10, 10) : 0;
  const ry = Number.isFinite(tilt.rotateY) ? clampRange(tilt.rotateY, -10, 10) : 0;
  const magnitude = Math.abs(rx) + Math.abs(ry);
  return {
    // Calmer 21 Dec ("lay low, not too much"): offsets, blurs and
    // opacities roughly 40-50% gentler than G2, sheen travel narrower.
    // Still layered and visible at rest, never flat.
    shadowX: clampRange(-ry * 1.4, -16, 16) + 0,
    shadowY: clampRange(8 + rx * 1.0 + magnitude * 0.2, 2, 22) + 0,
    contactBlur: clampRange(5 + magnitude * 0.35, 5, 12) + 0,
    ambientBlur: clampRange(18 + magnitude * 1.2, 18, 40) + 0,
    contactOpacity: clampRange(0.1 + magnitude * 0.006, 0.1, 0.22) + 0,
    ambientOpacity: clampRange(0.18 + magnitude * 0.005, 0.18, 0.3) + 0,
    sheenX: clampRange(42 + ry * 2.5, 20, 74) + 0,
    sheenY: clampRange(30 - rx * 2.0, 14, 56) + 0,
    sheenOpacity: clampRange(0.14 + magnitude * 0.009, 0.14, 0.28) + 0,
  };
}

/** Layered cast shadow: close dark contact shadow + far soft ambient
 * shadow + inset top rim light. Shadow offsets come from tiltLightState. */
export function formatTiltShadow(state: TiltLightState): string {
  const contactX = state.shadowX * 0.35;
  const contactY = state.shadowY * 0.35 + 2;
  return (
    contactX.toFixed(1) + "px " + contactY.toFixed(1) + "px " + state.contactBlur.toFixed(1) +
    "px rgb(15 10 40 / " + state.contactOpacity.toFixed(2) + "), " +
    state.shadowX.toFixed(1) + "px " + (state.shadowY + 10).toFixed(1) + "px " +
    state.ambientBlur.toFixed(1) + "px -12px rgb(15 10 40 / " + state.ambientOpacity.toFixed(2) +
    "), inset 0 1px 0 rgb(255 255 255 / " + state.sheenOpacity.toFixed(2) + ")"
  );
}

/** CSS custom properties poppy-fx paints each frame (with the transform),
 * so styles.css can drive the cast shadow and the ::after sheen from the
 * same spring state without per-frame string building in CSS. */
export function tiltLightCssVars(tilt: TiltTarget): Record<string, string> {
  const s = tiltLightState(tilt);
  return {
    "--augur-shadow-x": s.shadowX.toFixed(1) + "px",
    "--augur-shadow-y": s.shadowY.toFixed(1) + "px",
    "--augur-contact-blur": s.contactBlur.toFixed(1) + "px",
    "--augur-ambient-blur": s.ambientBlur.toFixed(1) + "px",
    "--augur-contact-opacity": s.contactOpacity.toFixed(3),
    "--augur-ambient-opacity": s.ambientOpacity.toFixed(3),
    "--augur-sheen-x": s.sheenX.toFixed(1) + "%",
    "--augur-sheen-y": s.sheenY.toFixed(1) + "%",
    "--augur-sheen-opacity": s.sheenOpacity.toFixed(3),
  };
}

/**
 * Menu tabs (21 Dec, Debola: "every tab on the menu pops out like a 3D
 * model — give them their own shadow when on light mode"): shadow state
 * for a popping header pill / menu tile, mirroring .augur-tab-shadow in
 * styles.css. pop 0 = resting flat tab, 1 = fully popped/lifted (the
 * active tab). Lifting grows and shifts the shadow; pressing
 * (pressed=true) tightens it again as the tab settles down under the
 * finger. Pure and clamped: wild values can never fling a shadow.
 */
export interface TabShadowState {
  offsetX: number;
  offsetY: number;
  blur: number;
  opacity: number;
}

export function tabShadowState(pop: number, pressed: boolean = false): TabShadowState {
  const p = Number.isFinite(pop) ? clampRange(pop, 0, 1) : 0;
  if (pressed) {
    return {
      offsetX: p * 0.3 + 0,
      offsetY: 1 + p * 1 + 0,
      blur: 4 + p * 2 + 0,
      opacity: 0.09 + p * 0.03 + 0,
    };
  }
  return {
    // Same calmer pass as the home cards: popped tab still lifts
    // clearly, just with a softer shadow (0.20 max, was 0.32).
    offsetX: -p + 0,
    offsetY: 1 + p * 4 + 0,
    blur: 5 + p * 9 + 0,
    opacity: 0.08 + p * 0.12 + 0,
  };
}

/** Static per-tab shadow for reduced-motion users (styles.css reduced blocks). */
export const STATIC_TAB_SHADOW: TabShadowState = { offsetX: 0, offsetY: 2, blur: 5, opacity: 0.14 };

export function formatTabShadow(state: TabShadowState): string {
  return (
    state.offsetX.toFixed(1) + "px " + state.offsetY.toFixed(1) + "px " +
    state.blur.toFixed(1) + "px rgb(15 10 40 / " + state.opacity.toFixed(2) +
    "), inset 0 1px 0 rgb(255 255 255 / 0.35)"
  );
}
