import { base, en, Faker, type Randomizer } from '@faker-js/faker';
import { MAX_SEED, type Rng } from '../shared/prng';
import type { EnRecord } from '../shared/record';
import { ageOn, digits, drawBirthdate, pad } from './common';
import { US_STATES } from './us-states';

/**
 * The EN person: faker `en` names and places, a 555-01XX phone and a ZIP
 * that belongs to the state.
 */
export function generateEn(seed: number, rng: Rng, today: Date): EnRecord {
  const faker = fakerOn(rng);

  const gender = rng.pick(['male', 'female'] as const);
  const given = faker.person.firstName(gender);
  const family = faker.person.lastName();
  const givenAscii = asciiLower(given);
  const familyAscii = asciiLower(family);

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

/** faker `en` driven by our PRNG instead of its own Mersenne Twister. */
function fakerOn(rng: Rng): Faker {
  const randomizer: Randomizer = {
    next: rng.next,
    // The PRNG is seeded once, by `generate`; faker never reseeds it.
    seed: () => undefined,
  };
  return new Faker({ locale: [en, base], randomizer });
}

/** A NANP area code `NXX`, never an N11 service code (211, 911, …). */
function areaCode(rng: Rng): string {
  const n = rng.int(2, 9);
  const x1 = rng.int(0, 9);
  const x2 = x1 === 1 ? rng.pick([0, 2, 3, 4, 5, 6, 7, 8, 9] as const) : rng.int(0, 9);
  return `${String(n)}${String(x1)}${String(x2)}`;
}

function asciiLower(text: string): string {
  return text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
}
