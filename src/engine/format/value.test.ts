import { describe, expect, it } from 'vitest';
import type { Classification, FieldType, FormatHints } from '../../shared/field-type';
import { TEST_JA_RECORD, TEST_RECORD, withoutBuilding } from '../../shared/test-record';
import { passwordFrom, valueFor, type Control } from './value';

const text = (inputType = 'text'): Control => ({ kind: 'text', inputType });
const choice: Control = { kind: 'choice' };

function as(fieldType: FieldType, extra: Partial<Classification> = {}): Classification {
  return { fieldType, decidedBy: 'label', formatHints: {}, ...extra };
}

const hints = (formatHints: FormatHints): Partial<Classification> => ({ formatHints });

describe('valueFor — EN record', () => {
  it.each<[FieldType, string]>([
    ['fullName', 'Jane Doe'],
    ['givenName', 'Jane'],
    ['familyName', 'Doe'],
    ['email', 'jane.doe42@example.com'],
    ['emailConfirm', 'jane.doe42@example.com'],
    ['username', 'janed417'],
    ['phone', '415-555-0142'],
    ['zip', '94107'],
    ['state', 'CA'],
    ['city', 'San Francisco'],
    ['street', '500 Market St'],
    ['building', 'Suite 210'],
    ['country', 'United States'],
    ['age', '36'],
    ['gender', 'Female'],
    ['company', 'Acme Corp'],
    ['department', 'Engineering'],
    ['jobTitle', 'Product Manager'],
    ['url', 'https://example.com/janed417'],
  ])('%s → %s', (fieldType, want) => {
    expect(valueFor(TEST_RECORD, as(fieldType), text())).toBe(want);
  });

  it('spells the state out for selects and radios', () => {
    expect(valueFor(TEST_RECORD, as('state'), choice)).toBe('California');
  });

  it('gives password and confirm the same seeded password', () => {
    const password = valueFor(TEST_RECORD, as('password'), text('password'));
    expect(password).toBe(passwordFrom(TEST_RECORD.passwordSeed));
    expect(valueFor(TEST_RECORD, as('passwordConfirm'), text('password'))).toBe(password);
  });

  it('writes free text as a sentence', () => {
    expect(valueFor(TEST_RECORD, as('freeText'), text())).toMatch(/^[A-Z].+\.$/);
  });

  describe('birthdate', () => {
    it('uses ISO for date inputs and choice controls', () => {
      expect(valueFor(TEST_RECORD, as('birthdate'), text('date'))).toBe('1990-04-05');
      expect(valueFor(TEST_RECORD, as('birthdate'), choice)).toBe('1990-04-05');
      expect(valueFor(TEST_RECORD, as('birthdate'), text('month'))).toBe('1990-04');
      expect(valueFor(TEST_RECORD, as('birthdate'), text('datetime-local'))).toBe(
        '1990-04-05T09:00',
      );
    });

    it('uses US order in text fields unless the label spells a pattern', () => {
      expect(valueFor(TEST_RECORD, as('birthdate'), text())).toBe('04/05/1990');
      expect(
        valueFor(TEST_RECORD, as('birthdate', hints({ datePattern: 'yyyy.mm.dd' })), text()),
      ).toBe('1990.04.05');
      expect(
        valueFor(TEST_RECORD, as('birthdate', hints({ datePattern: 'dd-mm-yyyy' })), text()),
      ).toBe('05-04-1990');
    });

    it('slices split parts without leading zeros', () => {
      expect(valueFor(TEST_RECORD, as('birthdate', { part: 'year' }), choice)).toBe('1990');
      expect(valueFor(TEST_RECORD, as('birthdate', { part: 'month' }), choice)).toBe('4');
      expect(valueFor(TEST_RECORD, as('birthdate', { part: 'day' }), text())).toBe('5');
    });
  });

  it('has no value for types the EN record does not hold', () => {
    for (const fieldType of [
      'generic',
      'kanaFull',
      'kanaFamily',
      'kanaGiven',
      'romajiName',
      'prefecture',
      'addressKana',
      'companyKana',
    ] as const) {
      expect(valueFor(TEST_RECORD, as(fieldType), text())).toBeUndefined();
    }
  });

  it('has no building value when the record has no building line', () => {
    expect(valueFor(withoutBuilding(TEST_RECORD), as('building'), text())).toBeUndefined();
  });
});

describe('valueFor — JA record', () => {
  it.each<[FieldType, string]>([
    ['fullName', '佐藤　優太'],
    ['familyName', '佐藤'],
    ['givenName', '優太'],
    ['kanaFull', 'サトウ　ユウタ'],
    ['kanaFamily', 'サトウ'],
    ['kanaGiven', 'ユウタ'],
    ['romajiName', 'Yuta Sato'],
    ['email', 'yuta.sato42@example.jp'],
    ['emailConfirm', 'yuta.sato42@example.jp'],
    ['username', 'yutas417'],
    ['phone', '090-1234-5678'],
    ['zip', '100-0005'],
    ['prefecture', '東京都'],
    ['state', '東京都'],
    ['city', '千代田区'],
    ['street', '丸の内1丁目2-3'],
    ['building', 'サンハイツ 203'],
    ['addressKana', 'トウキョウトチヨダクマルノウチ'],
    ['country', '日本'],
    ['age', '36'],
    ['gender', '男性'],
    ['company', '株式会社山田商事'],
    ['companyKana', 'カブシキガイシャヤマダショウジ'],
    ['department', '営業部'],
    ['jobTitle', '課長'],
    ['url', 'https://example.jp/yutas417'],
  ])('%s → %s', (fieldType, want) => {
    expect(valueFor(TEST_JA_RECORD, as(fieldType), text())).toBe(want);
  });

  it('renders kana in hiragana when the label asks for ひらがな', () => {
    const hiragana = hints({ script: 'hiragana' });
    expect(valueFor(TEST_JA_RECORD, as('kanaFull', hiragana), text())).toBe('さとう　ゆうた');
    expect(valueFor(TEST_JA_RECORD, as('kanaFamily', hiragana), text())).toBe('さとう');
    expect(valueFor(TEST_JA_RECORD, as('companyKana', hiragana), text())).toBe(
      'かぶしきがいしゃやまだしょうじ',
    );
  });

  it('uses year-first dates in text fields', () => {
    expect(valueFor(TEST_JA_RECORD, as('birthdate'), text())).toBe('1990/04/05');
    expect(valueFor(TEST_JA_RECORD, as('birthdate'), text('date'))).toBe('1990-04-05');
  });

  it('writes free text in Japanese', () => {
    expect(valueFor(TEST_JA_RECORD, as('freeText'), text())).toMatch(/^[ぁ-んァ-ヶ一-龠].+。$/);
  });

  it('has no building value when the record has no building line', () => {
    expect(valueFor(withoutBuilding(TEST_JA_RECORD), as('building'), text())).toBeUndefined();
  });

  it('has no value for an unclassified field', () => {
    expect(valueFor(TEST_JA_RECORD, as('generic'), text())).toBeUndefined();
  });
});

describe('passwordFrom', () => {
  it('is 12 characters with every character class, reproducible from the seed', () => {
    for (let seed = 0; seed < 200; seed++) {
      const password = passwordFrom(seed);
      expect(password).toHaveLength(12);
      expect(password).toMatch(/[a-z]/);
      expect(password).toMatch(/[A-Z]/);
      expect(password).toMatch(/\d/);
      expect(password).toMatch(/[^a-zA-Z\d]/);
      expect(passwordFrom(seed)).toBe(password);
    }
    expect(passwordFrom(1)).not.toBe(passwordFrom(2));
  });
});
