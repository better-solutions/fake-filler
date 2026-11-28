import type { PersonRecord } from './record';

/** A fixed, hand-written EN record for tests that need a person but not `generate`. */
export const TEST_RECORD: PersonRecord = {
  locale: 'en',
  seed: 42,
  name: { given: 'Jane', family: 'Doe', full: 'Jane Doe' },
  gender: 'female',
  birthdate: '1990-04-05',
  age: 36,
  email: 'jane.doe42@example.com',
  username: 'janed417',
  phone: '415-555-0142',
  address: {
    zip: '94107',
    state: 'California',
    stateCode: 'CA',
    city: 'San Francisco',
    street: '500 Market St',
    building: 'Suite 210',
    country: 'United States',
  },
  company: { name: 'Acme Corp', department: 'Engineering', jobTitle: 'Product Manager' },
  passwordSeed: 7,
};

/** `record` with no address line 2. */
export function withoutBuilding(record: PersonRecord): PersonRecord {
  const { zip, state, stateCode, city, street, country } = record.address;
  return { ...record, address: { zip, state, stateCode, city, street, country } };
}
