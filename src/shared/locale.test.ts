import { describe, expect, it } from 'vitest';
import type { FieldType, TypedField } from './field-type';
import { describeLocale, JA_ONLY_FIELD_TYPES, resolveLocale } from './locale';

const typed = (...fieldTypes: FieldType[]): TypedField[] =>
  fieldTypes.map((fieldType) => ({ fieldType }));

describe('resolveLocale', () => {
  it('keeps the requested locale when no field needs JA', () => {
    expect(resolveLocale('en', typed('email', 'fullName', 'zip', 'state', 'generic'))).toEqual({
      locale: 'en',
    });
    expect(resolveLocale('ja', typed('email'))).toEqual({ locale: 'ja' });
  });

  it.each<FieldType>([
    'kanaFull',
    'kanaFamily',
    'kanaGiven',
    'romajiName',
    'prefecture',
    'addressKana',
    'companyKana',
  ])('a %s field forces JA and says so', (fieldType) => {
    expect(resolveLocale('en', typed('email', fieldType))).toEqual({
      locale: 'ja',
      upgrade: { from: 'en', because: fieldType },
    });
  });

  it('names the first JA-only field it met', () => {
    expect(
      resolveLocale('en', typed('fullName', 'kanaFamily', 'prefecture')).upgrade?.because,
    ).toBe('kanaFamily');
  });

  it('records no upgrade when JA was already chosen', () => {
    expect(resolveLocale('ja', typed('kanaFamily'))).toEqual({ locale: 'ja' });
  });

  it('a zip split 3+4 (〒) forces JA; a whole zip does not', () => {
    expect(
      resolveLocale('en', [
        { fieldType: 'email' },
        { fieldType: 'zip', part: { index: 0, of: 2 } },
        { fieldType: 'zip', part: { index: 1, of: 2 } },
      ]),
    ).toEqual({ locale: 'ja', upgrade: { from: 'en', because: 'zip' } });
    expect(resolveLocale('en', typed('zip'))).toEqual({ locale: 'en' });
  });

  it('keeps US address-level1 (state) out of the JA-only set', () => {
    expect(JA_ONLY_FIELD_TYPES.has('state')).toBe(false);
    expect(JA_ONLY_FIELD_TYPES.has('zip')).toBe(false);
  });
});

describe('describeLocale', () => {
  it('spells out an upgrade for the report', () => {
    expect(describeLocale({ locale: 'en' })).toBe('EN');
    expect(describeLocale({ locale: 'ja', upgrade: { from: 'en', because: 'kanaFamily' } })).toBe(
      'JA · upgraded from EN because of kanaFamily',
    );
  });
});
