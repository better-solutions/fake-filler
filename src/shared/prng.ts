/**
 * Small seeded PRNG (sfc32 seeded through splitmix32). Deterministic across
 * platforms, so a record seed reproduces the same person anywhere. Used by
 * `generate` in the service worker and by the format step for values derived
 * from a record seed (the password).
 */

export interface Rng {
  /** Uniform float in [0, 1). */
  next: () => number;
  /** Uniform integer in [min, max], both inclusive. */
  int: (min: number, max: number) => number;
  /** Uniform element of a non-empty list. */
  pick: <T>(items: readonly [T, ...T[]]) => T;
}

const UINT32 = 0x1_0000_0000;

/** Largest seed a record can carry: seeds are unsigned 32-bit integers. */
export const MAX_SEED = UINT32 - 1;

export function createRng(seed: number): Rng {
  const next = sfc32(seed >>> 0);
  const int = (min: number, max: number): number => min + Math.floor(next() * (max - min + 1));
  return {
    next,
    int,
    pick: (items) => items[int(0, items.length - 1)] ?? items[0],
  };
}

function sfc32(seed: number): () => number {
  const mix = splitmix32(seed);
  let a = mix();
  let b = mix();
  let c = mix();
  let d = mix();
  return () => {
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return (t >>> 0) / UINT32;
  };
}

function splitmix32(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x9e3779b9) | 0;
    let z = state;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
    return (z ^ (z >>> 16)) >>> 0;
  };
}
