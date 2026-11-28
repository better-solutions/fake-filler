import type { EnRecord, JaRecord } from './record';

/** A fixed, hand-written EN record for tests that need a person but not `generate`. */
export const TEST_RECORD: EnRecord = {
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

/** A fixed, hand-written JA record: one consistent person, readings and all. */
export const TEST_JA_RECORD: JaRecord = {
  locale: 'ja',
  seed: 42,
  name: {
    family: '佐藤',
    given: '優太',
    full: '佐藤　優太',
    kana: { family: 'サトウ', given: 'ユウタ', full: 'サトウ　ユウタ' },
    romaji: { family: 'Sato', given: 'Yuta', full: 'Yuta Sato' },
  },
  gender: 'male',
  birthdate: '1990-04-05',
  age: 36,
  email: 'yuta.sato42@example.jp',
  username: 'yutas417',
  phone: '090-1234-5678',
  landline: '03-3123-4567',
  address: {
    zip: '100-0005',
    prefecture: '東京都',
    prefectureKana: 'トウキョウト',
    prefectureCode: 13,
    city: '千代田区',
    cityKana: 'チヨダク',
    town: '丸の内',
    townKana: 'マルノウチ',
    block: '1丁目2-3',
    building: 'サンハイツ 203',
    country: '日本',
  },
  company: {
    name: '株式会社山田商事',
    kana: 'カブシキガイシャヤマダショウジ',
    department: '営業部',
    jobTitle: '課長',
  },
  passwordSeed: 7,
};

/** `record` with no address line 2. */
export function withoutBuilding<T extends EnRecord | JaRecord>(record: T): T {
  const address = { ...record.address };
  delete address.building;
  return { ...record, address };
}
