import { describe, expect, it } from 'vitest';
import type { Classification, FieldType, FormatHints } from '../../shared/field-type';
import { TEST_JA_RECORD, TEST_RECORD } from '../../shared/test-record';
import {
  formatField,
  genericValue,
  type Constraints,
  type FieldContext,
  type Formatted,
} from './format';
import { passwordFrom, type Control } from './value';

const text = (inputType = 'text'): Control => ({ kind: 'text', inputType });

function as(fieldType: FieldType, formatHints: FormatHints = {}, part?: Classification['part']) {
  const c: Classification = { fieldType, decidedBy: 'label', formatHints };
  return part === undefined ? c : { ...c, part };
}

function ja(
  fieldType: FieldType,
  formatHints: FormatHints = {},
  ctx: Partial<FieldContext> = {},
  part?: Classification['part'],
): Formatted | undefined {
  return formatField(TEST_JA_RECORD, as(fieldType, formatHints, part), {
    control: text(),
    ...ctx,
  });
}

const within = (constraints: Constraints, control = text()): Partial<FieldContext> => ({
  control,
  constraints,
});

describe('formatField — kana script and width', () => {
  it('defaults to full-width katakana', () => {
    expect(ja('kanaFull')).toEqual({ value: 'サトウ　ユウタ' });
  });

  it('honours an explicit script or width hint first', () => {
    expect(ja('kanaFamily', { script: 'hiragana' })?.value).toBe('さとう');
    expect(ja('companyKana', { script: 'hiragana' })?.value).toBe('かぶしきがいしゃやまだしょうじ');
    expect(ja('kanaFull', { width: 'half' })?.value).toBe('ｻﾄｳ ﾕｳﾀ');
    expect(ja('kanaGiven', { script: 'katakana', labelScript: 'hiragana' })?.value).toBe('ユウタ');
  });

  it('probes the pattern before the label word: first rendering that matches wins', () => {
    expect(ja('kanaFamily', {}, within({ pattern: '[ぁ-ん]+' }))?.value).toBe('さとう');
    expect(
      ja('kanaFamily', { labelScript: 'hiragana' }, within({ pattern: '[ァ-ヶー]+' })),
    ).toEqual({ value: 'サトウ' });
    expect(ja('kanaFamily', {}, within({ pattern: '[ｦ-ﾟ]+' }))?.value).toBe('ｻﾄｳ');
  });

  it('falls back to the script of the label word (ふりがな → hiragana)', () => {
    expect(ja('kanaFull', { labelScript: 'hiragana' })?.value).toBe('さとう　ゆうた');
    expect(ja('kanaFull', { labelScript: 'katakana' })?.value).toBe('サトウ　ユウタ');
  });

  it('renders a split part after slicing it', () => {
    expect(ja('kanaFull', { script: 'hiragana' }, {}, { index: 1, of: 2 })?.value).toBe('ゆうた');
    expect(ja('kanaFull', { width: 'half' }, {}, { index: 0, of: 2 })?.value).toBe('ｻﾄｳ');
  });

  it('keeps an explicit hint against the pattern and reports the field invalid', () => {
    expect(ja('kanaFamily', { script: 'hiragana' }, within({ pattern: '[ァ-ヶー]+' }))).toEqual({
      value: 'さとう',
      invalid: 'value does not match the pattern',
    });
  });

  it('ignores a pattern the browser would ignore too', () => {
    expect(ja('kanaFamily', {}, within({ pattern: '[' }))).toEqual({ value: 'サトウ' });
  });
});

describe('formatField — digits and hyphens', () => {
  it('defaults to half-width, hyphenated', () => {
    expect(ja('phone')).toEqual({ value: '090-1234-5678' });
    expect(ja('zip')).toEqual({ value: '100-0005' });
  });

  it('drops hyphens or widens digits on a label hint', () => {
    expect(ja('phone', { noHyphen: true })?.value).toBe('09012345678');
    expect(ja('zip', { width: 'full' })?.value).toBe('１００－０００５');
    expect(ja('zip', { width: 'full', noHyphen: true })?.value).toBe('１０００００５');
  });

  it('probes the pattern for hyphens and width', () => {
    expect(ja('phone', {}, within({ pattern: '\\d{10,11}' }))?.value).toBe('09012345678');
    expect(ja('zip', {}, within({ pattern: '[０-９]{3}－[０-９]{4}' }))?.value).toBe(
      '１００－０００５',
    );
  });

  it('drops hyphens, without reporting it, when the value is too long for maxlength', () => {
    expect(ja('zip', {}, within({ maxLength: 7 }))).toEqual({ value: '1000005' });
    expect(ja('phone', {}, within({ maxLength: 11 }))).toEqual({ value: '09012345678' });
  });

  it('truncates when no rendering fits, and reports it adjusted', () => {
    expect(ja('phone', {}, within({ maxLength: 8 }))).toEqual({
      value: '09012345',
      adjusted: 'truncated to maxlength 8',
    });
  });

  it('leaves split parts alone', () => {
    expect(ja('phone', {}, { constraints: { maxLength: 3 } }, { index: 0, of: 3 })).toEqual({
      value: '090',
    });
  });
});

describe('formatField — safe phone numbers', () => {
  it('switches JA phones to the reserved-looking ranges', () => {
    const options = { safePhones: true };
    expect(ja('phone', {}, { options })?.value).toBe('090-0000-5678');
    expect(ja('phone', { phoneLine: 'landline' }, { options })?.value).toBe('03-0000-4567');
    expect(ja('phone', { noHyphen: true }, { options })?.value).toBe('09000005678');
  });

  it('is off by default', () => {
    expect(ja('phone')?.value).toBe('090-1234-5678');
  });
});

describe('formatField — JA text width', () => {
  it('keeps the canonical text unless the label asks for a width', () => {
    expect(ja('building')?.value).toBe('サンハイツ 203');
    expect(ja('building', { width: 'full' })?.value).toBe('サンハイツ　２０３');
    expect(ja('street', { width: 'full' })?.value).toBe('丸の内１丁目２－３');
  });
});

describe('formatField — shortening address lines', () => {
  const siblings = new Set<FieldType>(['street']);
  const full = '東京都千代田区丸の内1丁目2-3　サンハイツ 203';
  const street = (maxLength: number) => ja('street', {}, { siblings, constraints: { maxLength } });

  it('fills the whole line when it fits', () => {
    expect(street(full.length)).toEqual({ value: full });
  });

  it('drops the building, then the 番地, before truncating', () => {
    expect(street(full.length - 1)).toEqual({
      value: '東京都千代田区丸の内1丁目2-3',
      adjusted: 'shortened: dropped the building',
    });
    expect(street(12)).toEqual({
      value: '東京都千代田区丸の内',
      adjusted: 'shortened: dropped the building and 番地',
    });
    expect(street(5)).toEqual({ value: '東京都千代', adjusted: 'truncated to maxlength 5' });
  });
});

describe('formatField — min/max', () => {
  it('clamps a number into [min, max] on its step and reports it adjusted', () => {
    expect(ja('age', {}, within({ min: '40' }, text('number')))).toEqual({
      value: '40',
      adjusted: 'clamped to min 40',
    });
    expect(ja('age', {}, within({ max: '30' }, text('number')))).toEqual({
      value: '30',
      adjusted: 'clamped to max 30',
    });
    expect(ja('age', {}, within({ min: '0', step: '5' }, text('number')))).toEqual({
      value: '35',
      adjusted: 'snapped to step 5',
    });
    expect(ja('age', {}, within({ min: '20', max: '65' }, text('number')))).toEqual({
      value: '36',
    });
  });

  it('clamps a date into [min, max]', () => {
    expect(ja('birthdate', {}, within({ max: '1985-12-31' }, text('date')))).toEqual({
      value: '1985-12-31',
      adjusted: 'clamped to max 1985-12-31',
    });
    expect(ja('birthdate', {}, within({ min: '2000-01-01' }, text('date')))).toEqual({
      value: '2000-01-01',
      adjusted: 'clamped to min 2000-01-01',
    });
    expect(ja('birthdate', {}, within({ min: '1980-01-01' }, text('date')))).toEqual({
      value: '1990-04-05',
    });
  });

  it('snaps a clamped value back onto the step, inside [min, max]', () => {
    expect(ja('age', {}, within({ min: '0', max: '3', step: '5' }, text('number')))).toEqual({
      value: '0',
      adjusted: 'clamped to max 3',
    });
  });

  it('keeps the truncation reason when a value is also clamped', () => {
    expect(ja('age', {}, within({ maxLength: 1, max: '30' }, text('number')))).toEqual({
      value: '3',
      adjusted: 'truncated to maxlength 1',
    });
    expect(ja('birthdate', {}, within({ maxLength: 4, min: '2000' }, text('month')))).toEqual({
      value: '2000',
      adjusted: 'truncated to maxlength 4; clamped to min 2000',
    });
  });

  it('ignores min/max on text fields and bounds that do not parse', () => {
    expect(ja('age', {}, within({ max: '30' }))).toEqual({ value: '36' });
    expect(ja('age', {}, within({ max: 'x', step: 'any' }, text('number')))).toEqual({
      value: '36',
    });
  });
});

describe('formatField — password', () => {
  const password = (constraints: Constraints, fieldType: FieldType = 'password') =>
    formatField(TEST_RECORD, as(fieldType), { control: text('password'), constraints });

  it('is the seeded 12-character password by default, also for the confirm field', () => {
    expect(password({})).toEqual({ value: passwordFrom(TEST_RECORD.passwordSeed) });
    expect(password({}, 'passwordConfirm')).toEqual(password({}));
  });

  it('takes its length from clamp(12, minlength, maxlength)', () => {
    expect(password({ maxLength: 8 })?.value).toHaveLength(8);
    expect(password({ minLength: 16 })?.value).toHaveLength(16);
    expect(password({ minLength: 4, maxLength: 64 })?.value).toHaveLength(12);
  });

  it('tries further seeded passwords until one meets the pattern', () => {
    const pattern = '.*[A-Z]{2}.*';
    const result = password({ pattern });
    expect(result?.value).toMatch(new RegExp(`^${pattern}$`));
    expect(result?.invalid).toBeUndefined();
    expect(password({ pattern })).toEqual(result);
  });

  it('reports invalid after 20 attempts that miss the pattern', () => {
    expect(password({ pattern: '[a-z]+' })).toEqual({
      value: passwordFrom(TEST_RECORD.passwordSeed),
      invalid: 'value does not match the pattern',
    });
  });
});

describe('formatField — other fields', () => {
  it('truncates any value longer than maxlength', () => {
    expect(ja('email', {}, within({ maxLength: 9 }))).toEqual({
      value: 'yuta.sato',
      adjusted: 'truncated to maxlength 9',
    });
  });

  it('reports a value that misses the pattern as invalid, without retrying', () => {
    expect(ja('username', {}, within({ pattern: '[A-Z]+' }))).toEqual({
      value: 'yutas417',
      invalid: 'value does not match the pattern',
    });
  });

  it('passes choice controls through untouched', () => {
    expect(
      formatField(TEST_JA_RECORD, as('kanaFull', { script: 'hiragana' }), {
        control: { kind: 'choice' },
        constraints: { maxLength: 1 },
      }),
    ).toEqual({ value: 'サトウ　ユウタ' });
  });

  it('has nothing for a field the record does not hold', () => {
    expect(ja('generic')).toBeUndefined();
    expect(formatField(TEST_RECORD, as('kanaFull'), { control: text() })).toBeUndefined();
  });

  it('leaves EN text unconverted', () => {
    expect(
      formatField(TEST_RECORD, as('fullName', { width: 'full' }), { control: text() }),
    ).toEqual({ value: 'Jane Doe' });
  });
});

describe('genericValue', () => {
  it('fills text within minlength and maxlength', () => {
    expect(genericValue(text(), {}, 'Lorem ipsum')).toEqual({ value: 'Lorem ipsum' });
    expect(genericValue(text(), { minLength: 20 }, 'Lorem ipsum')).toEqual({
      value: 'Lorem ipsum Lorem ipsum',
    });
    expect(genericValue(text('textarea'), { maxLength: 5 }, 'Lorem ipsum')).toEqual({
      value: 'Lorem',
    });
  });

  it('gives typed inputs a value their type accepts', () => {
    expect(genericValue(text('email'), {}, 'x').value).toBe('lorem.ipsum@example.com');
    expect(genericValue(text('tel'), {}, 'x').value).toBe('555-0100');
    expect(genericValue(text('url'), {}, 'x').value).toBe('https://example.com/');
    expect(genericValue(text('date'), {}, 'x').value).toBe('1990-04-05');
    expect(genericValue(text('datetime-local'), {}, 'x').value).toBe('1990-04-05T09:30');
    expect(genericValue(text('month'), {}, 'x').value).toBe('1990-04');
    expect(genericValue(text('week'), {}, 'x').value).toBe('1990-W14');
    expect(genericValue(text('time'), {}, 'x').value).toBe('09:30');
    expect(genericValue(text('color'), {}, 'x').value).toBe('#336699');
  });

  it('keeps numbers and ranges in [min, max] on the step', () => {
    expect(genericValue(text('number'), {}, 'x').value).toBe('42');
    expect(genericValue(text('number'), { min: '50' }, 'x').value).toBe('50');
    expect(genericValue(text('number'), { max: '10' }, 'x').value).toBe('10');
    expect(genericValue(text('number'), { min: '1', max: '100', step: '10' }, 'x').value).toBe(
      '41',
    );
    expect(genericValue(text('number'), { min: '0', max: '1', step: '0.1' }, 'x').value).toBe('1');
    expect(genericValue(text('range'), {}, 'x').value).toBe('50');
    expect(genericValue(text('range'), { min: '0', max: '10', step: '3' }, 'x').value).toBe('6');
    expect(genericValue(text('number'), { min: '0', max: '9', step: '4' }, 'x').value).toBe('8');
  });

  it('clamps dates into [min, max]', () => {
    expect(genericValue(text('date'), { min: '2020-01-01' }, 'x').value).toBe('2020-01-01');
    expect(genericValue(text('date'), { max: '1980-01-01' }, 'x').value).toBe('1980-01-01');
  });

  it('reports a pattern it does not meet as invalid', () => {
    expect(genericValue(text(), { pattern: '\\d+' }, 'Lorem ipsum')).toEqual({
      value: 'Lorem ipsum',
      invalid: 'value does not match the pattern',
    });
    expect(genericValue(text(), { pattern: '[A-Za-z ]+' }, 'Lorem ipsum')).toEqual({
      value: 'Lorem ipsum',
    });
  });

  it('passes choice controls the text', () => {
    expect(genericValue({ kind: 'choice' }, { maxLength: 1 }, 'Lorem')).toEqual({
      value: 'Lorem',
    });
  });
});
