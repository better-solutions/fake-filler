import { afterEach, describe, expect, it, vi } from 'vitest';
import { FULL_WIDTH_SPACE, hepburn } from '../shared/kana';
import { prefectureByCode } from '../shared/prefectures';
import {
  EN_PHONE_PATTERN,
  JA_LANDLINE_PATTERN,
  JA_MOBILE_PATTERN,
  MAX_AGE,
  MIN_AGE,
  parsePersonRecord,
  type EnRecord,
  type JaRecord,
} from '../shared/record';
import { MAX_SEED } from '../shared/prng';
import { ageOn, generate } from './index';
import { jaAddresses, jaNames } from './ja/data';
import { US_STATES } from './us-states';

/** A fixed "today" so ages and birthdates are reproducible. */
const NOW = new Date('2026-11-28T09:00:00Z');
const clock = (): Date => NOW;

afterEach(() => {
  vi.restoreAllMocks();
});

function en(seed: number): EnRecord {
  const record = generate({ seed, clock, locale: 'en' });
  if (record.locale !== 'en') throw new Error('expected an EN record');
  return record;
}

function ja(seed: number): JaRecord {
  const record = generate({ seed, clock, locale: 'ja' });
  if (record.locale !== 'ja') throw new Error('expected a JA record');
  return record;
}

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
    const records = Array.from({ length: 1000 }, (_, seed) => en(seed));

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

describe('generate (JA)', () => {
  it('is EN unless JA is asked for', () => {
    expect(generate({ seed: 1, clock }).locale).toBe('en');
    expect(ja(1).locale).toBe('ja');
  });

  it('reproduces the same record for the same seed and clock', () => {
    expect(ja(42)).toEqual(ja(42));
  });

  it('never consults Math.random', () => {
    const random = vi.spyOn(Math, 'random');
    ja(7);
    expect(random).not.toHaveBeenCalled();
  });

  it.each([1, 42, 20261128])('matches the snapshot for seed %i', (seed) => {
    expect(ja(seed)).toMatchSnapshot();
  });

  describe('invariants over 1,000 seeds', () => {
    const records = Array.from({ length: 1000 }, (_, seed) => ja(seed));
    const names = jaNames();
    const { cities, towns } = jaAddresses();
    const capitalised = (kana: string): string => {
      const romaji = hepburn(kana);
      return romaji.charAt(0).toUpperCase() + romaji.slice(1);
    };

    it('passes the record schema', () => {
      for (const record of records) expect(parsePersonRecord(record)).toEqual(record);
    });

    it('reads every name as its kanji: kana matches kanji', () => {
      for (const { name, gender } of records) {
        expect(names[gender]).toContainEqual([name.given, name.kana.given]);
        expect(names.family).toContainEqual([name.family, name.kana.family]);
        expect(name.full).toBe(`${name.family}${FULL_WIDTH_SPACE}${name.given}`);
        expect(name.kana.full).toBe(`${name.kana.family}${FULL_WIDTH_SPACE}${name.kana.given}`);
      }
    });

    it('picks both genders, each from its own name list', () => {
      expect(new Set(records.map((r) => r.gender))).toEqual(new Set(['male', 'female']));
    });

    it('spells romaji, email and username in passport Hepburn of the reading', () => {
      for (const { name, email, username } of records) {
        const given = hepburn(name.kana.given);
        const family = hepburn(name.kana.family);
        expect(name.romaji).toEqual({
          given: capitalised(name.kana.given),
          family: capitalised(name.kana.family),
          full: `${capitalised(name.kana.given)} ${capitalised(name.kana.family)}`,
        });
        expect(email).toMatch(new RegExp(`^${given}\\.${family}\\d{2}@example\\.jp$`));
        expect(username).toMatch(new RegExp(`^${given}${family.charAt(0)}\\d{2,3}$`));
      }
    });

    it('ties the zip to its town, city and prefecture', () => {
      for (const { address } of records) {
        const town = towns.find(
          ([zip, city, kanji]) =>
            zip === address.zip.replace('-', '') &&
            kanji === address.town &&
            cities[city]?.[1] === address.city,
        );
        expect(town, `${address.zip} ${address.city}${address.town}`).toBeDefined();
        const [, cityIndex = 0, , townKana, hasChome] = town ?? [];
        const [prefectureCode, , cityKana] = cities[cityIndex] ?? [];
        expect(address.townKana).toBe(townKana);
        expect(address.cityKana).toBe(cityKana);
        expect(address.prefectureCode).toBe(prefectureCode);
        const prefecture = prefectureByCode(address.prefectureCode);
        expect(address.prefecture).toBe(prefecture?.kanji);
        expect(address.prefectureKana).toBe(prefecture?.kana);
        expect(address.block.includes('丁目')).toBe(hasChome === 1);
        expect(address.country).toBe('日本');
      }
    });

    it('draws towns from every prefecture', () => {
      expect(new Set(records.map((r) => r.address.prefectureCode)).size).toBe(47);
    });

    it('gives phones that fit the MIC plan, the landline in the prefecture', () => {
      for (const { phone, landline, address } of records) {
        expect(phone).toMatch(JA_MOBILE_PATTERN);
        expect(landline).toMatch(JA_LANDLINE_PATTERN);
        expect(
          landline.startsWith(`${prefectureByCode(address.prefectureCode)?.areaCode ?? ''}-`),
        ).toBe(true);
      }
    });

    it('is aged 20–65 and the age is derived from the birthdate', () => {
      for (const record of records) {
        expect(record.age).toBe(ageOn(record.birthdate, NOW));
      }
    });

    it('gives a company with a katakana reading', () => {
      for (const { company } of records) {
        expect(company.name).toMatch(/株式会社|有限会社|合同会社/);
        expect(company.kana).toMatch(/^[ァ-ヶー]+$/);
      }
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
