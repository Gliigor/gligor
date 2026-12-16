/**
 * Deterministic maths for the race simulation.
 *
 * Math.sin / Math.cos / Math.exp may give slightly different answers in
 * different browsers, which would make a replayed run drift. These versions
 * only use + - * / and Math.round / Math.sqrt / Math.floor, which every
 * JavaScript engine computes bit for bit the same, so the server can replay a
 * run and get exactly the time the player saw.
 */
export const PI = 3.141592653589793;
export const TAU = 6.283185307179586;
const HALF_PI = 1.5707963267948966;

/** Wrap an angle into [-PI, PI]. */
export function wrap(a: number): number {
  return a - TAU * Math.round(a / TAU);
}

/** sin on [-PI/2, PI/2] via its Taylor series (error < 1e-9). */
function sinCore(x: number): number {
  const x2 = x * x;
  return (
    x *
    (1 +
      x2 *
        (-1 / 6 +
          x2 * (1 / 120 + x2 * (-1 / 5040 + x2 * (1 / 362880 + x2 * (-1 / 39916800 + x2 * (1 / 6227020800)))))))
  );
}

export function dsin(a: number): number {
  let x = wrap(a);
  if (x > HALF_PI) x = PI - x;
  else if (x < -HALF_PI) x = -PI - x;
  return sinCore(x);
}

export function dcos(a: number): number {
  return dsin(a + HALF_PI);
}

export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

/** Small, fast, deterministic random numbers (mulberry32). */
export function rng(seed: number) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** Turn a string such as "2026-12-16" into a 32-bit seed. */
export function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
