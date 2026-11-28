import { describe, expect, it } from 'vitest';
import { parsePersonRecord, type EnRecord, type JaRecord } from './record';
import { TEST_JA_RECORD, TEST_RECORD, withoutBuilding } from './test-record';

describe('person record schema', () => {
  it('accepts a well-formed EN record', () => {
    expect(parsePersonRecord(TEST_RECORD)).toEqual(TEST_RECORD);
  });

  it('accepts a record without a building line', () => {
    expect(parsePersonRecord(withoutBuilding(TEST_RECORD))).toBeDefined();
  });

  it.each<[string, Record<string, unknown>]>([
    ['a phone outside 555-0100–0199', { phone: '415-555-0200' }],
    ['a phone with a 0/1 area code', { phone: '115-555-0142' }],
    ['a non-calendar birthdate', { birthdate: '1990-02-30' }],
    ['an age below 20', { age: 19 }],
    ['an age above 65', { age: 66 }],
    ['a non-email', { email: 'jane.doe' }],
    ['a username with capitals', { username: 'JaneD42' }],
    ['a negative seed', { seed: -1 }],
    ['a fractional seed', { seed: 1.5 }],
    ['a seed above 32 bits', { seed: 2 ** 32 }],
    ['a third gender', { gender: 'other' }],
    ['an empty name part', { name: { given: ' ', family: 'Doe', full: 'Doe' } }],
  ])('rejects %s', (_name, change) => {
    expect(parsePersonRecord({ ...TEST_RECORD, ...change })).toBeUndefined();
  });

  it('rejects a malformed ZIP or state code', () => {
    const withAddress = (change: Partial<EnRecord['address']>) => ({
      ...TEST_RECORD,
      address: { ...TEST_RECORD.address, ...change },
    });
    expect(parsePersonRecord(withAddress({ zip: '9410' }))).toBeUndefined();
    expect(parsePersonRecord(withAddress({ stateCode: 'Ca' }))).toBeUndefined();
  });

  it('rejects a locale it does not know', () => {
    expect(parsePersonRecord({ ...TEST_RECORD, locale: 'fr' })).toBeUndefined();
  });
});

describe('JA person record schema', () => {
  it('accepts a well-formed JA record, with or without a building', () => {
    expect(parsePersonRecord(TEST_JA_RECORD)).toEqual(TEST_JA_RECORD);
    expect(parsePersonRecord(withoutBuilding(TEST_JA_RECORD))).toBeDefined();
  });

  it('does not accept a JA record under the EN locale', () => {
    expect(parsePersonRecord({ ...TEST_JA_RECORD, locale: 'en' })).toBeUndefined();
  });

  it.each<[string, Partial<JaRecord>]>([
    ['a mobile outside 070/080/090', { phone: '050-1234-5678' }],
    ['a mobile with C = 0', { phone: '090-0234-5678' }],
    ['an unhyphenated mobile', { phone: '09012345678' }],
    ['a landline of 11 digits', { landline: '03-31234-5678' }],
    ['a landline exchange starting 0/1', { landline: '03-1123-4567' }],
    ['a landline without its trunk 0', { landline: '3-3123-45678' }],
  ])('rejects %s', (_name, change) => {
    expect(parsePersonRecord({ ...TEST_JA_RECORD, ...change })).toBeUndefined();
  });

  it.each<[string, Partial<JaRecord['name']>]>([
    ['hiragana readings', { kana: { family: 'さとう', given: 'ユウタ', full: 'さとう　ユウタ' } }],
    ['half-width katakana', { kana: { family: 'ｻﾄｳ', given: 'ユウタ', full: 'ｻﾄｳ　ユウタ' } }],
    [
      'a full reading with an ASCII space',
      { kana: { family: 'サトウ', given: 'ユウタ', full: 'サトウ ユウタ' } },
    ],
    ['lowercase romaji', { romaji: { family: 'sato', given: 'Yuta', full: 'Yuta sato' } }],
  ])('rejects %s', (_name, change) => {
    const name = { ...TEST_JA_RECORD.name, ...change };
    expect(parsePersonRecord({ ...TEST_JA_RECORD, name })).toBeUndefined();
  });

  it.each<[string, Partial<JaRecord['address']>]>([
    ['an unhyphenated zip', { zip: '1000005' }],
    ['a prefecture code of 48', { prefectureCode: 48 }],
    ['a 番地 in words', { block: '一丁目' }],
    ['a town reading in hiragana', { townKana: 'まるのうち' }],
  ])('rejects %s', (_name, change) => {
    const address = { ...TEST_JA_RECORD.address, ...change };
    expect(parsePersonRecord({ ...TEST_JA_RECORD, address })).toBeUndefined();
  });
});
