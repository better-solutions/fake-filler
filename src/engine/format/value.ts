import type { Classification } from '../../shared/field-type';
import { toHiragana } from '../../shared/kana';
import type { Locale } from '../../shared/locale';
import { createRng } from '../../shared/prng';
import type { EnRecord, JaRecord, PersonRecord } from '../../shared/record';

/**
 * The format step, first cut: render a canonical person-record value for one
 * classified field. `undefined` means the record holds nothing for this field
 * type, and the engine fills it generically instead.
 */

/** The kind of control a value is rendered for. */
export type Control =
  /** A text-like `<input>` (by its `type`) or a `<textarea>` (`textarea`). */
  | { kind: 'text'; inputType: string }
  /** A select, radio group or widget: the value is matched against option labels. */
  | { kind: 'choice' };

export function valueFor(
  record: PersonRecord,
  classification: Classification,
  control: Control,
): string | undefined {
  return record.locale === 'ja'
    ? jaValue(record, classification, control)
    : enValue(record, classification, control);
}

function enValue(record: EnRecord, c: Classification, control: Control): string | undefined {
  const { name, address, company } = record;
  switch (c.fieldType) {
    case 'fullName':
      return name.full;
    case 'givenName':
      return name.given;
    case 'familyName':
      return name.family;
    case 'phone':
      return record.phone;
    case 'zip':
      return address.zip;
    case 'state':
      // Free-text state fields expect the USPS code; option lists usually show the name.
      return control.kind === 'choice' ? address.state : address.stateCode;
    case 'city':
      return address.city;
    case 'street':
      return address.street;
    case 'building':
      return address.building;
    case 'country':
      return address.country;
    case 'gender':
      return record.gender === 'male' ? 'Male' : 'Female';
    case 'company':
      return company.name;
    case 'department':
      return company.department;
    case 'jobTitle':
      return company.jobTitle;
    case 'url':
      return `https://example.com/${record.username}`;
    case 'freeText':
      return FREE_TEXT.en;
    default:
      return sharedValue(record, c, control, DEFAULT_DATE_PATTERN.en);
  }
}

function jaValue(record: JaRecord, c: Classification, control: Control): string | undefined {
  const { name, address, company } = record;
  const kana = (katakana: string): string =>
    c.formatHints.script === 'hiragana' ? toHiragana(katakana) : katakana;
  switch (c.fieldType) {
    case 'fullName':
      return name.full;
    case 'givenName':
      return name.given;
    case 'familyName':
      return name.family;
    case 'kanaFull':
      return kana(name.kana.full);
    case 'kanaFamily':
      return kana(name.kana.family);
    case 'kanaGiven':
      return kana(name.kana.given);
    case 'romajiName':
      return name.romaji.full;
    case 'phone':
      return record.phone;
    case 'zip':
      return address.zip;
    case 'prefecture':
    case 'state':
      return address.prefecture;
    case 'city':
      return address.city;
    case 'street':
      return `${address.town}${address.block}`;
    case 'building':
      return address.building;
    case 'addressKana':
      return kana(`${address.prefectureKana}${address.cityKana}${address.townKana}`);
    case 'country':
      return address.country;
    case 'gender':
      return record.gender === 'male' ? '男性' : '女性';
    case 'company':
      return company.name;
    case 'companyKana':
      return kana(company.kana);
    case 'department':
      return company.department;
    case 'jobTitle':
      return company.jobTitle;
    case 'url':
      return `https://example.jp/${record.username}`;
    case 'freeText':
      return FREE_TEXT.ja;
    default:
      return sharedValue(record, c, control, DEFAULT_DATE_PATTERN.ja);
  }
}

/** Values every locale renders the same way; `undefined` for anything else. */
function sharedValue(
  record: PersonRecord,
  { fieldType, part, formatHints }: Classification,
  control: Control,
  datePattern: string,
): string | undefined {
  switch (fieldType) {
    case 'email':
    case 'emailConfirm':
      return record.email;
    case 'username':
      return record.username;
    case 'password':
    case 'passwordConfirm':
      return passwordFrom(record.passwordSeed);
    case 'birthdate':
      return part === undefined
        ? renderDate(record.birthdate, control, formatHints.datePattern ?? datePattern)
        : datePart(record.birthdate, part);
    case 'age':
      return String(record.age);
    default:
      return undefined;
  }
}

const FREE_TEXT = {
  en: 'This is sample text entered by Fake Filler for testing.',
  ja: 'これはFake Fillerが入力したテスト用のサンプルテキストです。',
} as const satisfies Record<Locale, string>;

/** Free-text dates: US order in EN, year first in JA, unless the label spells a pattern. */
const DEFAULT_DATE_PATTERN = {
  en: 'mm/dd/yyyy',
  ja: 'yyyy/mm/dd',
} as const satisfies Record<Locale, string>;

function renderDate(iso: string, control: Control, pattern: string): string {
  if (control.kind === 'choice') return iso;
  switch (control.inputType) {
    case 'date':
      return iso;
    case 'month':
      return iso.slice(0, 7);
    case 'datetime-local':
      return `${iso}T09:00`;
    default: {
      const [yyyy = '', mm = '', dd = ''] = iso.split('-');
      return pattern.replace('yyyy', yyyy).replace('mm', mm).replace('dd', dd);
    }
  }
}

function datePart(iso: string, part: 'year' | 'month' | 'day'): string {
  const [year = 0, month = 0, day = 0] = iso.split('-').map(Number);
  return String({ year, month, day }[part]);
}

const LOWER = 'abcdefghijkmnopqrstuvwxyz';
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const DIGITS = '23456789';
const SYMBOLS = '!#$%&*+-=?@_';
const PASSWORD_LENGTH = 12;

/**
 * The record's password, rendered from its seed: 12 characters with at least
 * one lowercase, uppercase, digit and symbol. Look-alikes (l/1, O/0, I) are
 * left out so a tester can retype it.
 */
export function passwordFrom(seed: number): string {
  const rng = createRng(seed);
  const char = (pool: string): string => pool.charAt(rng.int(0, pool.length - 1));
  const all = LOWER + UPPER + DIGITS + SYMBOLS;
  const chars = [char(LOWER), char(UPPER), char(DIGITS), char(SYMBOLS)];
  while (chars.length < PASSWORD_LENGTH) chars.push(char(all));
  // Fisher–Yates, so the guaranteed classes are not always up front.
  for (let i = chars.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [chars[i], chars[j]] = [chars[j] ?? '', chars[i] ?? ''];
  }
  return chars.join('');
}
