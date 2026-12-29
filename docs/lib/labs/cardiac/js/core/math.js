/* ============================================================================
 * math.js — small vector / numeric helpers used by the cardiac engine.
 * Coordinate convention (patient frame, all units cm unless stated):
 *   +x = towards patient's LEFT
 *   +y = INFERIOR (head → foot)
 *   +z = POSTERIOR (front → back)
 * Angles in the frontal plane (x,y) are measured counter-clockwise from +x,
 * which matches the clinical convention: 0° = lead I, +90° = aVF, −90° = aVL.
 * ==========================================================================*/

export const v3 = (x = 0, y = 0, z = 0) => [x, y, z];

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
export const deg2rad = (d) => (d * Math.PI) / 180;
export const rad2deg = (r) => (r * 180) / Math.PI;

/** Rotate a vector in the frontal plane (x,y). Positive angle → inferior/left. */
export function rotZ(v, deg) {
  const a = deg2rad(deg), c = Math.cos(a), s = Math.sin(a);
  return [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]];
}

/** Rotate a vector about the x axis (tilt anterior/posterior). +deg → posterior. */
export function rotX(v, deg) {
  const a = deg2rad(deg), c = Math.cos(a), s = Math.sin(a);
  return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c];
}

/** Frontal-plane angle of a vector, in degrees, clinical convention. */
export function frontalAngle(v) {
  return rad2deg(Math.atan2(v[1], v[0]));
}

/** Smooth 0→1 step used to build plateau-shaped (ST segment) waveforms. */
export function smoothstep(x, a, b) {
  if (b === a) return x < a ? 0 : 1;
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Small deterministic PRNG (mulberry32) so a given seed always replays. */
export function rng(seed = 1) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Gaussian approximated with a rational function (fast, no Math.exp). */
export function gauss(x, sigma) {
  const u = x / sigma;
  return Math.exp(-0.5 * u * u);
}

export const sum = (arr) => arr.reduce((a, b) => a + b, 0);
export const mean = (arr) => (arr.length ? sum(arr) / arr.length : 0);

export function quantile(arr, q) {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const i = clamp(Math.round((s.length - 1) * q), 0, s.length - 1);
  return s[i];
}
