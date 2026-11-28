/** Draws and helpers every locale's generator shares. */
import type { Rng } from '../shared/prng';
import { MAX_AGE, MIN_AGE } from '../shared/record';

const DAY_MS = 86_400_000;

/** Age in whole years on `now`'s (UTC) date. */
export function ageOn(birthdate: string, now: Date): number {
  const [year = 0, month = 0, day = 0] = birthdate.split('-').map(Number);
  const nowMonth = now.getUTCMonth() + 1;
  const hadBirthday = nowMonth > month || (nowMonth === month && now.getUTCDate() >= day);
  return now.getUTCFullYear() - year - (hadBirthday ? 0 : 1);
}

/** A uniform birthdate between the oldest MAX_AGE and the youngest MIN_AGE birthday. */
export function drawBirthdate(rng: Rng, now: Date): string {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const d = now.getUTCDate();
  const youngest = Date.UTC(y - MIN_AGE, m, d);
  // The day after the (MAX_AGE + 1)th birthday-to-be is the oldest MAX_AGE birthdate.
  const oldest = Date.UTC(y - MAX_AGE - 1, m, d) + DAY_MS;
  const days = Math.round((youngest - oldest) / DAY_MS);
  return new Date(oldest + rng.int(0, days) * DAY_MS).toISOString().slice(0, 10);
}

/** `count` random decimal digits, zero-padded. */
export function digits(rng: Rng, count: number): string {
  return pad(rng.int(0, 10 ** count - 1), count);
}

export function pad(value: number, width: number): string {
  return String(value).padStart(width, '0');
}
