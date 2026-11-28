import { afterEach, describe, expect, it, vi } from 'vitest';
import { EN_PHONE_PATTERN, MAX_AGE, MIN_AGE, parsePersonRecord } from '../shared/record';
import { MAX_SEED } from '../shared/prng';
import { ageOn, generate } from './index';
import { US_STATES } from './us-states';

/** A fixed "today" so ages and birthdates are reproducible. */
const NOW = new Date('2026-11-28T09:00:00Z');
const clock = (): Date => NOW;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('generate (EN)', () => {
  it('reproduces the same record for the same seed and clock', () => {
    expect(generate({ seed: 42, clock })).toEqual(generate({ seed: 42, clock }));
  });

  it('builds different people for different seeds', () => {
    const emails = new Set([1, 2, 3, 4, 5].map((seed) => generate({ seed, clock }).email));
    expect(emails.size).toBe(5);
  });

  it('keeps the seed it was built from', () => {
    expect(generate({ seed: 20261128, clock }).seed).toBe(20261128);
  });

  it('draws a fresh seed when none is given', () => {
    const record = generate({ clock });
    expect(Number.isInteger(record.seed)).toBe(true);
    expect(record.seed).toBeGreaterThanOrEqual(0);
    expect(record.seed).toBeLessThanOrEqual(MAX_SEED);
  });

  it('never consults Math.random: every draw comes from the seeded PRNG', () => {
    const random = vi.spyOn(Math, 'random');
    generate({ seed: 7, clock });
    expect(random).not.toHaveBeenCalled();
  });

  it.each([1, 42, 20261128])('matches the snapshot for seed %i', (seed) => {
    expect(generate({ seed, clock })).toMatchSnapshot();
  });

  describe('invariants over 1,000 seeds', () => {
    const records = Array.from({ length: 1000 }, (_, seed) => generate({ seed, clock }));

    it('passes the record schema', () => {
      for (const record of records) expect(parsePersonRecord(record)).toEqual(record);
    });

    it('is aged 20–65 and the age is derived from the birthdate', () => {
      const ages = new Set<number>();
      for (const record of records) {
        expect(record.age).toBe(ageOn(record.birthdate, NOW));
        expect(record.age).toBeGreaterThanOrEqual(MIN_AGE);
        expect(record.age).toBeLessThanOrEqual(MAX_AGE);
        ages.add(record.age);
      }
      expect(ages).toContain(MIN_AGE);
      expect(ages).toContain(MAX_AGE);
    });

    it('derives email and username from the name', () => {
      for (const { name, email, username } of records) {
        const given = asciiLower(name.given);
        const family = asciiLower(name.family);
        expect(email).toMatch(new RegExp(`^${given}\\.${family}\\d{2}@example\\.com$`));
        expect(username).toMatch(new RegExp(`^${given}${family.charAt(0)}\\d{2,3}$`));
        expect(name.full).toBe(`${name.given} ${name.family}`);
      }
    });

    it('uses the NANP fictional phone range', () => {
      for (const { phone } of records) {
        expect(phone).toMatch(EN_PHONE_PATTERN);
        expect(phone, 'no N11 service code').not.toMatch(/^\d11-/);
      }
    });

    it('gives a ZIP that belongs to the state, in the United States', () => {
      for (const { address } of records) {
        const state = US_STATES.find((s) => s.code === address.stateCode);
        expect(state?.name).toBe(address.state);
        const prefix = Number(address.zip.slice(0, 3));
        const inRange = state?.zipPrefixes.some(([lo, hi]) => prefix >= lo && prefix <= hi);
        expect(inRange, `${address.zip} in ${address.stateCode}`).toBe(true);
        expect(address.country).toBe('United States');
      }
    });

    it('picks both genders', () => {
      expect(new Set(records.map((r) => r.gender))).toEqual(new Set(['male', 'female']));
    });
  });
});

describe('ageOn', () => {
  it('counts a birthday only once it has passed', () => {
    expect(ageOn('2000-11-28', NOW)).toBe(26);
    expect(ageOn('2000-11-29', NOW)).toBe(25);
    expect(ageOn('2000-02-29', new Date('2026-02-28T12:00:00Z'))).toBe(25);
    expect(ageOn('2000-02-29', new Date('2026-03-01T12:00:00Z'))).toBe(26);
  });
});

function asciiLower(text: string): string {
  return text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
}
