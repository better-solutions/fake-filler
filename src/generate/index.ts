/**
 * `generate`: builds the whole person record for one fill. Runs only in the
 * service worker (faker never ships to content scripts). Every draw — ours and
 * faker's — comes from one seeded PRNG, and "today" comes from an injected
 * clock, so a seed plus a date reproduces the same person.
 */
import { base, en, Faker, type Randomizer } from '@faker-js/faker';
import { createRng, MAX_SEED, type Rng } from '../shared/prng';
import type { PersonRecord } from '../shared/record';
import { MAX_AGE, MIN_AGE } from '../shared/record';
import { US_STATES } from './us-states';

export type Clock = () => Date;

export interface GenerateOptions {
  /** Unsigned 32-bit seed; a fresh random one when omitted. */
  seed?: number;
  /** "Today", for the birthdate and age; the system clock when omitted. */
  clock?: Clock;
}

const systemClock: Clock = () => new Date();

export function generate({
  seed = randomSeed(),
  clock = systemClock,
}: GenerateOptions = {}): PersonRecord {
  const rng = createRng(seed);
  const faker = fakerOn(rng);

  const gender = rng.pick(['male', 'female'] as const);
  const given = faker.person.firstName(gender);
  const family = faker.person.lastName();
  const givenAscii = asciiLower(given);
  const familyAscii = asciiLower(family);

  // Read "today" once, so age and birthdate agree even across midnight.
  const today = clock();
  const birthdate = drawBirthdate(rng, today);
  const state = rng.pick(US_STATES);
  const [lo, hi] = rng.pick(state.zipPrefixes);

  return {
    locale: 'en',
    seed,
    name: { given, family, full: `${given} ${family}` },
    gender,
    birthdate,
    age: ageOn(birthdate, today),
    email: `${givenAscii}.${familyAscii}${digits(rng, 2)}@example.com`,
    username: `${givenAscii}${familyAscii.charAt(0)}${digits(rng, rng.int(2, 3))}`,
    phone: `${areaCode(rng)}-555-01${digits(rng, 2)}`,
    address: {
      zip: `${pad(rng.int(lo, hi), 3)}${pad(rng.int(1, 99), 2)}`,
      state: state.name,
      stateCode: state.code,
      city: faker.location.city(),
      street: faker.location.streetAddress(),
      building: faker.location.secondaryAddress(),
      country: 'United States',
    },
    company: {
      name: faker.company.name(),
      department: faker.commerce.department(),
      jobTitle: faker.person.jobTitle(),
    },
    passwordSeed: rng.int(0, MAX_SEED),
  };
}

/** Age in whole years on `now`'s (UTC) date. */
export function ageOn(birthdate: string, now: Date): number {
  const [year = 0, month = 0, day = 0] = birthdate.split('-').map(Number);
  const nowMonth = now.getUTCMonth() + 1;
  const hadBirthday = nowMonth > month || (nowMonth === month && now.getUTCDate() >= day);
  return now.getUTCFullYear() - year - (hadBirthday ? 0 : 1);
}

/** faker `en` driven by our PRNG instead of its own Mersenne Twister. */
function fakerOn(rng: Rng): Faker {
  const randomizer: Randomizer = {
    next: rng.next,
    // The PRNG is seeded once, by `generate`; faker never reseeds it.
    seed: () => undefined,
  };
  return new Faker({ locale: [en, base], randomizer });
}

const DAY_MS = 86_400_000;

/** A uniform birthdate between the oldest MAX_AGE and the youngest MIN_AGE birthday. */
function drawBirthdate(rng: Rng, now: Date): string {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const d = now.getUTCDate();
  const youngest = Date.UTC(y - MIN_AGE, m, d);
  // The day after the (MAX_AGE + 1)th birthday-to-be is the oldest MAX_AGE birthdate.
  const oldest = Date.UTC(y - MAX_AGE - 1, m, d) + DAY_MS;
  const days = Math.round((youngest - oldest) / DAY_MS);
  return new Date(oldest + rng.int(0, days) * DAY_MS).toISOString().slice(0, 10);
}

/** A NANP area code `NXX`, never an N11 service code (211, 911, …). */
function areaCode(rng: Rng): string {
  const n = rng.int(2, 9);
  const x1 = rng.int(0, 9);
  const x2 = x1 === 1 ? rng.pick([0, 2, 3, 4, 5, 6, 7, 8, 9] as const) : rng.int(0, 9);
  return `${String(n)}${String(x1)}${String(x2)}`;
}

function randomSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
}

function digits(rng: Rng, count: number): string {
  return pad(rng.int(0, 10 ** count - 1), count);
}

function pad(value: number, width: number): string {
  return String(value).padStart(width, '0');
}

function asciiLower(text: string): string {
  return text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
}
