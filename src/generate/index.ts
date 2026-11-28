/**
 * `generate`: builds the whole person record for one fill. Runs only in the
 * service worker (faker and the JA dataset never ship to content scripts).
 * Every draw — ours and faker's — comes from one seeded PRNG, and "today"
 * comes from an injected clock, so a seed plus a date reproduces the same
 * person.
 */
import type { Locale } from '../shared/locale';
import { createRng } from '../shared/prng';
import type { PersonRecord } from '../shared/record';
import { generateEn } from './en';
import { generateJa } from './ja';

export { ageOn } from './common';

export type Clock = () => Date;

export interface GenerateOptions {
  /** Unsigned 32-bit seed; a fresh random one when omitted. */
  seed?: number;
  /** "Today", for the birthdate and age; the system clock when omitted. */
  clock?: Clock;
  /** Whose person to build; EN when omitted. */
  locale?: Locale;
}

const systemClock: Clock = () => new Date();

export function generate({
  seed = randomSeed(),
  clock = systemClock,
  locale = 'en',
}: GenerateOptions = {}): PersonRecord {
  const rng = createRng(seed);
  // Read "today" once, so age and birthdate agree even across midnight.
  const today = clock();
  return locale === 'ja' ? generateJa(seed, rng, today) : generateEn(seed, rng, today);
}

function randomSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
}
