/** A seeded random number generator: same seed, same sequence, on every machine. */
export type Rng = {
  /** Uniform float in [0, 1). */
  next: () => number;
  /** Uniform float in [min, max). */
  range: (min: number, max: number) => number;
  /** Uniform integer in [min, max] (both inclusive). */
  int: (min: number, max: number) => number;
  /** Returns +1 or -1 with equal odds. */
  sign: () => 1 | -1;
};

/** Turns a number or string seed into an unsigned 32-bit integer (FNV-1a for strings). */
export function normalizeSeed(seed: number | string): number {
  if (typeof seed === "number") {
    if (!Number.isFinite(seed)) throw new Error(`Invalid seed: ${seed}`);
    return Math.trunc(seed) >>> 0;
  }
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** mulberry32: tiny, fast, and good enough for puzzle shapes (not for crypto). */
export function createRng(seed: number | string): Rng {
  let state = normalizeSeed(seed);
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (min, max) => min + (max - min) * next(),
    int: (min, max) => min + Math.floor((max - min + 1) * next()),
    sign: () => (next() < 0.5 ? -1 : 1),
  };
}

/** A random seed for a new puzzle (not reproducible; use it once, then share it). */
export function randomSeed(): number {
  return Math.floor(Math.random() * 4294967296) >>> 0;
}
