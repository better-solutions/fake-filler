import { describe, expect, it } from 'vitest';
import type { Classification, FieldType, FormatHints } from '../../shared/field-type';
import { TEST_JA_RECORD, TEST_RECORD, withoutBuilding } from '../../shared/test-record';
import { choiceFor, passwordFrom, passwordsFrom, valueFor, type Control } from './value';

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

  it('keeps kana canonical (katakana) whatever the label asks; the format step renders it', () => {
    expect(valueFor(TEST_JA_RECORD, as('kanaFull', hints({ script: 'hiragana' })), text())).toBe(
      'サトウ　ユウタ',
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

describe('valueFor — split groups', () => {
  const slice = (index: number, of: number): Partial<Classification> => ({ part: { index, of } });

  it('slices zip 3+4 and a 3-part phone from the canonical value', () => {
    expect(valueFor(TEST_JA_RECORD, as('zip', slice(0, 2)), text())).toBe('100');
    expect(valueFor(TEST_JA_RECORD, as('zip', slice(1, 2)), text())).toBe('0005');
    expect(valueFor(TEST_JA_RECORD, as('phone', slice(0, 3)), text())).toBe('090');
    expect(valueFor(TEST_JA_RECORD, as('phone', slice(1, 3)), text())).toBe('1234');
    expect(valueFor(TEST_JA_RECORD, as('phone', slice(2, 3)), text())).toBe('5678');
    expect(valueFor(TEST_RECORD, as('phone', slice(2, 3)), text())).toBe('0142');
  });

  it('keeps the tail together when the group has fewer parts than the value', () => {
    expect(valueFor(TEST_JA_RECORD, as('phone', slice(0, 2)), text())).toBe('090');
    expect(valueFor(TEST_JA_RECORD, as('phone', slice(1, 2)), text())).toBe('12345678');
  });

  it('has nothing for a part the value does not have', () => {
    expect(valueFor(TEST_RECORD, as('zip', slice(1, 2)), text())).toBeUndefined();
  });

  it('slices names in the locale order of the full name: 姓/名 in JA, given/family in EN', () => {
    expect(valueFor(TEST_JA_RECORD, as('fullName', slice(0, 2)), text())).toBe('佐藤');
    expect(valueFor(TEST_JA_RECORD, as('fullName', slice(1, 2)), text())).toBe('優太');
    expect(valueFor(TEST_JA_RECORD, as('kanaFull', slice(0, 2)), text())).toBe('サトウ');
    expect(valueFor(TEST_JA_RECORD, as('kanaFull', slice(1, 2)), text())).toBe('ユウタ');
    expect(valueFor(TEST_RECORD, as('fullName', slice(0, 2)), text())).toBe('Jane');
    expect(valueFor(TEST_RECORD, as('fullName', slice(1, 2)), text())).toBe('Doe');
  });

  it('joins the full name with a full-width space in JA and as "Given Family" in EN', () => {
    expect(valueFor(TEST_JA_RECORD, as('fullName'), text())).toBe('佐藤\u3000優太');
    expect(valueFor(TEST_RECORD, as('fullName'), text())).toBe('Jane Doe');
  });
});

describe('valueFor — phone line', () => {
  const landline = hints({ phoneLine: 'landline' });

  it('gives a landline field the landline and anything else the mobile', () => {
    expect(valueFor(TEST_JA_RECORD, as('phone', landline), text('tel'))).toBe('03-3123-4567');
    expect(valueFor(TEST_JA_RECORD, as('phone', hints({ phoneLine: 'mobile' })), text())).toBe(
      '090-1234-5678',
    );
    expect(
      valueFor(TEST_JA_RECORD, as('phone', { ...landline, part: { index: 0, of: 3 } }), text()),
    ).toBe('03');
  });

  it('has one phone in EN', () => {
    expect(valueFor(TEST_RECORD, as('phone', landline), text())).toBe('415-555-0142');
  });
});

describe('valueFor — sibling-aware address lines', () => {
  const street = (record: typeof TEST_RECORD | typeof TEST_JA_RECORD, siblings: FieldType[]) =>
    valueFor(record, as('street'), text(), new Set(siblings));

  it('puts every part no sibling takes into the JA street line', () => {
    expect(street(TEST_JA_RECORD, ['zip', 'street'])).toBe(
      '東京都千代田区丸の内1丁目2-3\u3000サンハイツ 203',
    );
    expect(street(TEST_JA_RECORD, ['prefecture', 'street', 'building'])).toBe(
      '千代田区丸の内1丁目2-3',
    );
    expect(street(TEST_JA_RECORD, ['state', 'city', 'street'])).toBe(
      '丸の内1丁目2-3\u3000サンハイツ 203',
    );
    expect(street(TEST_JA_RECORD, ['prefecture', 'city', 'street', 'building'])).toBe(
      '丸の内1丁目2-3',
    );
    expect(street(withoutBuilding(TEST_JA_RECORD), ['street'])).toBe(
      '東京都千代田区丸の内1丁目2-3',
    );
  });

  it('lets the JA city line take the street parts when there is no street field', () => {
    expect(
      valueFor(
        TEST_JA_RECORD,
        as('city'),
        text(),
        new Set<FieldType>(['prefecture', 'city', 'building']),
      ),
    ).toBe('千代田区丸の内1丁目2-3');
    expect(
      valueFor(
        TEST_JA_RECORD,
        as('city'),
        text(),
        new Set<FieldType>(['prefecture', 'city', 'street']),
      ),
    ).toBe('千代田区');
  });

  it('never repeats a part a sibling holds in the other address fields', () => {
    const all = new Set<FieldType>(['street']);
    expect(valueFor(TEST_JA_RECORD, as('prefecture'), text(), all)).toBe('東京都');
    expect(valueFor(TEST_JA_RECORD, as('building'), text(), all)).toBe('サンハイツ 203');
  });

  it('appends what no sibling takes to the EN address line 1', () => {
    expect(street(TEST_RECORD, ['street', 'building', 'city', 'state', 'zip'])).toBe(
      '500 Market St',
    );
    expect(street(TEST_RECORD, ['street', 'city', 'state'])).toBe('500 Market St, Suite 210');
    expect(street(TEST_RECORD, ['street', 'zip'])).toBe(
      '500 Market St, Suite 210, San Francisco, CA',
    );
  });

  it('keeps each line to its own parts when the siblings are unknown', () => {
    expect(valueFor(TEST_JA_RECORD, as('street'), text())).toBe('丸の内1丁目2-3');
  });
});

describe('valueFor — options', () => {
  it('drops the building, then the 番地, from an address line when asked to trim', () => {
    const all = new Set<FieldType>(['street']);
    const street = (trim: 0 | 1 | 2) =>
      valueFor(TEST_JA_RECORD, as('street'), text(), all, { trim });
    expect(street(0)).toBe('東京都千代田区丸の内1丁目2-3\u3000サンハイツ 203');
    expect(street(1)).toBe('東京都千代田区丸の内1丁目2-3');
    expect(street(2)).toBe('東京都千代田区丸の内');
    expect(valueFor(TEST_RECORD, as('street'), text(), new Set(['street']), { trim: 1 })).toBe(
      '500 Market St, San Francisco, CA',
    );
  });

  it('puts JA phones in the safe ranges, keeping the last four digits', () => {
    const safe = { safePhones: true };
    expect(valueFor(TEST_JA_RECORD, as('phone'), text(), undefined, safe)).toBe('090-0000-5678');
    expect(
      valueFor(
        TEST_JA_RECORD,
        as('phone', hints({ phoneLine: 'landline' })),
        text(),
        undefined,
        safe,
      ),
    ).toBe('03-0000-4567');
    expect(valueFor(TEST_RECORD, as('phone'), text(), undefined, safe)).toBe('415-555-0142');
  });
});

describe('choiceFor', () => {
  it('accepts the prefecture by JIS code, short name and romaji', () => {
    const { synonyms } = choiceFor(TEST_JA_RECORD, as('prefecture'));
    expect(synonyms).toEqual(
      expect.arrayContaining(['東京', '13', '013', 'JP-13', 'Tokyo', 'Tokyo-to']),
    );
  });

  it('accepts Hokkaido without a suffix and Osaka as -fu', () => {
    const hokkaido = {
      ...TEST_JA_RECORD,
      address: { ...TEST_JA_RECORD.address, prefecture: '北海道', prefectureCode: 1 },
    };
    expect(choiceFor(hokkaido, as('prefecture')).synonyms).toEqual(
      expect.arrayContaining(['北海道', '1', '01', 'Hokkaido']),
    );
    const osaka = {
      ...TEST_JA_RECORD,
      address: { ...TEST_JA_RECORD.address, prefecture: '大阪府', prefectureCode: 27 },
    };
    expect(choiceFor(osaka, as('state')).synonyms).toEqual(
      expect.arrayContaining(['大阪', 'Osaka-fu']),
    );
  });

  it('accepts the US state by its code', () => {
    expect(choiceFor(TEST_RECORD, as('state')).synonyms).toContain('CA');
  });

  it('accepts the country by its English, Japanese and ISO names', () => {
    expect(choiceFor(TEST_JA_RECORD, as('country')).synonyms).toEqual(
      expect.arrayContaining(['Japan', 'JP', 'JPN']),
    );
    expect(choiceFor(TEST_RECORD, as('country')).synonyms).toEqual(
      expect.arrayContaining(['USA', 'US', 'United States of America', 'アメリカ']),
    );
  });

  it('accepts gender synonyms and never picks a third value at random', () => {
    const male = choiceFor(TEST_JA_RECORD, as('gender'));
    expect(male.synonyms).toEqual(expect.arrayContaining(['男', 'Male', 'M', '1']));
    expect(male.synonyms).not.toContain('女');
    expect(male.avoid).toEqual(expect.arrayContaining(['その他', 'Other']));
    expect(choiceFor(TEST_RECORD, as('gender')).synonyms).toEqual(
      expect.arrayContaining(['女性', 'F', '2']),
    );
  });

  it('has nothing extra for other field types', () => {
    expect(choiceFor(TEST_RECORD, as('email'))).toEqual({ synonyms: [], avoid: [] });
    expect(choiceFor(TEST_JA_RECORD, as('city'))).toEqual({ synonyms: [], avoid: [] });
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

  it('takes a length, keeping as many character classes as fit', () => {
    expect(passwordFrom(3, 20)).toHaveLength(20);
    expect(passwordFrom(3, 2)).toMatch(/^[a-z][A-Z]$|^[A-Z][a-z]$/);
  });

  it('draws further attempts from the same stream, the first being passwordFrom', () => {
    const attempts = passwordsFrom(9, 12, 3);
    expect(attempts[0]).toBe(passwordFrom(9));
    expect(new Set(attempts).size).toBe(3);
  });
});
