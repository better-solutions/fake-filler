import { describe, expect, it } from 'vitest';
import { createRng, MAX_SEED } from './prng';

describe('createRng', () => {
  it('replays the same sequence for the same seed', () => {
    const a = createRng(7);
    const b = createRng(7);
    const draws = (rng: ReturnType<typeof createRng>) => Array.from({ length: 5 }, rng.next);
    expect(draws(a)).toEqual(draws(b));
  });

  it('gives different sequences for different seeds, including 0 and the max seed', () => {
    const firsts = [0, 1, 2, MAX_SEED].map((seed) => createRng(seed).next());
    expect(new Set(firsts).size).toBe(4);
  });

  it('draws floats in [0, 1) and ints within bounds', () => {
    const rng = createRng(123);
    for (let i = 0; i < 2000; i++) {
      const f = rng.next();
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThan(1);
      const n = rng.int(3, 5);
      expect([3, 4, 5]).toContain(n);
    }
  });

  it('picks every element of a list eventually', () => {
    const rng = createRng(9);
    const seen = new Set(Array.from({ length: 200 }, () => rng.pick(['a', 'b', 'c'] as const)));
    expect(seen).toEqual(new Set(['a', 'b', 'c']));
  });
});
