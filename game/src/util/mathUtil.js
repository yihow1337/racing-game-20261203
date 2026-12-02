// Small scalar and 2D helpers shared by the physics, the AI and the painters.
// Everything here is pure: no canvas, no game state.

export const TAU = Math.PI * 2;

export function clamp(value, low, high) {
  return value < low ? low : value > high ? high : value;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

/** 0 below `edge0`, 1 above `edge1`, smooth in between. */
export function smoothstep(edge0, edge1, value) {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** `value` wrapped into [0, span). */
export function wrap(value, span) {
  const r = value % span;
  return r < 0 ? r + span : r;
}

/** The shortest signed turn from angle `from` to angle `to`, in radians. */
export function angleDelta(from, to) {
  let d = (to - from) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

export function hypot2(x, y) {
  return Math.sqrt(x * x + y * y);
}

export function distance(ax, ay, bx, by) {
  return hypot2(bx - ax, by - ay);
}

/** Moves `value` toward `target` by at most `step`. */
export function approach(value, target, step) {
  if (value < target) return Math.min(value + step, target);
  return Math.max(value - step, target);
}

/** Exponential smoothing that behaves the same at any frame rate. */
export function damp(value, target, rate, dt) {
  return target + (value - target) * Math.exp(-rate * dt);
}

/** Metres per second as the HUD's whole km/h. */
export function toKph(metresPerSecond) {
  return Math.round(metresPerSecond * 3.6);
}

/** Pads a whole number with leading zeroes, for clocks and lap counters. */
export function pad2(n) {
  return n < 10 ? `0${n}` : String(n);
}
