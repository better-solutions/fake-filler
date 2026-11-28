import { describe, expect, it } from 'vitest';
import { parsePersonRecord, type PersonRecord } from './record';
import { TEST_RECORD, withoutBuilding } from './test-record';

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
    const withAddress = (change: Partial<PersonRecord['address']>) => ({
      ...TEST_RECORD,
      address: { ...TEST_RECORD.address, ...change },
    });
    expect(parsePersonRecord(withAddress({ zip: '9410' }))).toBeUndefined();
    expect(parsePersonRecord(withAddress({ stateCode: 'Ca' }))).toBeUndefined();
  });
});
