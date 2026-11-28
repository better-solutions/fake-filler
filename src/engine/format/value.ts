import type { Classification, DatePart, FieldType, SlicePart } from '../../shared/field-type';
import { FULL_WIDTH_SPACE } from '../../shared/kana';
import type { Locale } from '../../shared/locale';
import type { Wanted } from '../outcome';
import { prefectureByCode } from '../../shared/prefectures';
import { createRng } from '../../shared/prng';
import type { EnRecord, JaRecord, PersonRecord } from '../../shared/record';

/**
 * The canonical value of one classified field: what the person record holds
 * for it (full-width katakana, hyphenated phone and zip), sliced for a split
 * part. `undefined` means the record holds nothing for this field type, and
 * the engine fills it generically instead. Script, width, hyphens and
 * constraints are applied afterwards by `formatField`.
 */

/** The kind of control a value is rendered for. */
export type Control =
  /** A text-like `<input>` (by its `type`) or a `<textarea>` (`textarea`). */
  | { kind: 'text'; inputType: string }
  /** A select, radio group or widget: the value is matched against option labels. */
  | { kind: 'choice' };

/**
 * How much of an address line to drop to make it shorter: nothing, the
 * building, or the building and the 番地 too.
 */
export type AddressTrim = 0 | 1 | 2;

/** Choices that change a canonical value without re-rolling the record. */
export interface ValueOptions {
  /** Shorter address lines, for a field whose `maxlength` the whole line exceeds. */
  trim?: AddressTrim;
  /** JA phones in reserved-looking ranges: `090-0000-XXXX`, `03-0000-XXXX`. */
  safePhones?: boolean | undefined;
}

/**
 * Render the record's value for one field. `siblings` are the field types of
 * every field in the same form (or page): an address line gets only the
 * address parts no sibling takes. Without them, each line holds its own parts.
 * A split-group member gets its slice of the whole value.
 */
export function valueFor(
  record: PersonRecord,
  classification: Classification,
  control: Control,
  siblings?: ReadonlySet<FieldType>,
  options: ValueOptions = {},
): string | undefined {
  const whole =
    record.locale === 'ja'
      ? jaValue(record, classification, control, siblings, options)
      : enValue(record, classification, control, siblings, options.trim ?? 0);
  const { part } = classification;
  if (whole === undefined || part === undefined || typeof part === 'string') return whole;
  return sliceOf(whole, part);
}

/**
 * Part `index` of `of`, cut at the value's separators (hyphen, space,
 * full-width space). A value with more pieces than parts keeps its tail
 * together in the last part; a missing piece is `undefined`.
 */
function sliceOf(value: string, { index, of }: SlicePart): string | undefined {
  const separator = new RegExp(`[-\\s${FULL_WIDTH_SPACE}]+`);
  const pieces = value.split(separator).filter(Boolean);
  if (index < of - 1) return pieces[index];
  const tail = pieces.slice(index);
  if (tail.length === 0) return undefined;
  // Digits run together (phone 090 + 12345678); words keep a space between them.
  return tail.every((piece) => /^\d+$/.test(piece)) ? tail.join('') : tail.join(' ');
}

// ---------------------------------------------------------------- address lines

/** Address pieces in reading order, and the field type that holds each on its own. */
type AddressPiece = 'prefecture' | 'city' | 'street' | 'building';
const ADDRESS_PIECES: readonly AddressPiece[] = ['prefecture', 'city', 'street', 'building'];

/** Field types that take a part away from the combined line. In JA `state` is the prefecture. */
const PIECE_HOLDERS: Readonly<Record<AddressPiece, readonly FieldType[]>> = {
  prefecture: ['prefecture', 'state'],
  city: ['city'],
  street: ['street'],
  building: ['building'],
};

/**
 * The address parts one field writes. A field holds its own part; the
 * combined line — the street line, else (JA) the city line — also takes every
 * part that no sibling field holds.
 */
function addressPiecesOf(
  own: AddressPiece,
  siblings: ReadonlySet<FieldType> | undefined,
  cityAbsorbs: boolean,
): AddressPiece[] {
  if (siblings === undefined) return [own];
  const held = (part: AddressPiece): boolean =>
    PIECE_HOLDERS[part].some((type) => siblings.has(type));
  const combines = own === 'street' || (own === 'city' && cityAbsorbs && !held('street'));
  if (!combines) return [own];
  return ADDRESS_PIECES.filter((part) => part === own || !held(part));
}

function enValue(
  record: EnRecord,
  c: Classification,
  control: Control,
  siblings: ReadonlySet<FieldType> | undefined,
  trim: AddressTrim,
): string | undefined {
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
    case 'street': {
      // Line 1 reads street, building, then city and state: `500 Market St, Suite 210, …`.
      const parts = addressPiecesOf('street', siblings, false);
      const pieces = {
        street: address.street,
        building: trim > 0 ? undefined : address.building,
        city: address.city,
        prefecture: address.stateCode,
      } satisfies Record<AddressPiece, string | undefined>;
      const order: readonly AddressPiece[] = ['street', 'building', 'city', 'prefecture'];
      return order
        .filter((part) => parts.includes(part))
        .flatMap((part) => pieces[part] ?? [])
        .join(', ');
    }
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

function jaValue(
  record: JaRecord,
  c: Classification,
  control: Control,
  siblings: ReadonlySet<FieldType> | undefined,
  { trim = 0, safePhones = false }: ValueOptions,
): string | undefined {
  const { name, address, company } = record;
  const line = (own: AddressPiece): string | undefined => {
    const parts = addressPiecesOf(own, siblings, true);
    const pieces = {
      prefecture: address.prefecture,
      city: address.city,
      street: trim > 1 ? address.town : `${address.town}${address.block}`,
      building: trim > 0 ? undefined : address.building,
    } satisfies Record<AddressPiece, string | undefined>;
    const head = parts
      .filter((part) => part !== 'building')
      .map((part) => pieces[part])
      .join('');
    const building = parts.includes('building') ? pieces.building : undefined;
    if (head === '') return building;
    return building === undefined ? head : `${head}${FULL_WIDTH_SPACE}${building}`;
  };
  const phone = (line: 'mobile' | 'landline'): string => {
    const number = line === 'landline' ? record.landline : record.phone;
    if (!safePhones) return number;
    return `${SAFE_PHONE_PREFIX[line]}${number.slice(-4)}`;
  };
  switch (c.fieldType) {
    case 'fullName':
      return name.full;
    case 'givenName':
      return name.given;
    case 'familyName':
      return name.family;
    case 'kanaFull':
      return name.kana.full;
    case 'kanaFamily':
      return name.kana.family;
    case 'kanaGiven':
      return name.kana.given;
    case 'romajiName':
      return name.romaji.full;
    case 'phone':
      return phone(c.formatHints.phoneLine ?? 'mobile');
    case 'zip':
      return address.zip;
    case 'prefecture':
    case 'state':
      return address.prefecture;
    case 'city':
      return line('city');
    case 'street':
      return line('street');
    case 'building':
      return address.building;
    case 'addressKana':
      return `${address.prefectureKana}${address.cityKana}${address.townKana}`;
    case 'country':
      return address.country;
    case 'gender':
      return record.gender === 'male' ? '男性' : '女性';
    case 'company':
      return company.name;
    case 'companyKana':
      return company.kana;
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

/** The reserved-looking ranges of the "Safe phone numbers" setting; the record's last four digits follow. */
const SAFE_PHONE_PREFIX = { mobile: '090-0000-', landline: '03-0000-' } as const;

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
      return typeof part === 'string'
        ? datePart(record.birthdate, part)
        : renderDate(record.birthdate, control, formatHints.datePattern ?? datePattern);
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

function datePart(iso: string, part: DatePart): string {
  const [year = 0, month = 0, day = 0] = iso.split('-').map(Number);
  return String({ year, month, day }[part]);
}

// ---------------------------------------------------------------- option matching

/** What a select, radio group or listbox may match besides the wanted value itself. */
export type Choice = Required<Pick<Wanted, 'synonyms' | 'avoid'>>;

const NO_CHOICE: Choice = { synonyms: [], avoid: [] };

const GENDER_SYNONYMS = {
  male: ['男', '男性', 'Male', 'M', 'Man', '1'],
  female: ['女', '女性', 'Female', 'F', 'Woman', '2'],
} as const;

/** A person record never has a third gender, so these are never picked. */
const GENDER_AVOID = [
  'その他',
  'Other',
  '回答しない',
  '答えたくない',
  '無回答',
  '未回答',
  'Prefer not to say',
  'Not specified',
  'Unspecified',
];

const COUNTRY_SYNONYMS: Readonly<Record<string, readonly string[]>> = {
  日本: ['日本', '日本国', 'Japan', 'JP', 'JPN', '392'],
  'United States': [
    'United States',
    'United States of America',
    'USA',
    'US',
    'America',
    'アメリカ',
    'アメリカ合衆国',
    '米国',
    '840',
  ],
};

/** Romaji of a prefecture's suffix; 北海道 has none (道 is part of the name). */
const SUFFIX_ROMAJI: Readonly<Record<string, string>> = { 都: 'to', 府: 'fu', 県: 'ken' };

/**
 * Prefecture lists label options by name (東京都 or 東京), JIS code (13, 013,
 * JP-13) or romaji (Tokyo, Tokyo-to); the wanted value is the full name.
 */
function prefectureSynonyms(kanji: string, code: number): string[] {
  const prefecture = prefectureByCode(code);
  const suffix = kanji.slice(-1);
  const suffixRomaji = SUFFIX_ROMAJI[suffix];
  const synonyms = [
    kanji,
    String(code),
    String(code).padStart(2, '0'),
    String(code).padStart(3, '0'),
  ];
  synonyms.push(`JP-${String(code).padStart(2, '0')}`);
  if (suffixRomaji !== undefined) synonyms.push(kanji.slice(0, -1));
  if (prefecture !== undefined) {
    synonyms.push(prefecture.romaji);
    if (suffixRomaji !== undefined) {
      synonyms.push(`${prefecture.romaji}-${suffixRomaji}`, `${prefecture.romaji} ${suffixRomaji}`);
    }
  }
  return synonyms;
}

/**
 * Extra matches for a choice control: the option table of the field type
 * (prefecture, state, country, gender). Tried after the wanted value itself.
 */
export function choiceFor(record: PersonRecord, { fieldType }: Classification): Choice {
  switch (fieldType) {
    case 'prefecture':
    case 'state':
      return record.locale === 'ja'
        ? {
            synonyms: prefectureSynonyms(record.address.prefecture, record.address.prefectureCode),
            avoid: [],
          }
        : { synonyms: [record.address.state, record.address.stateCode], avoid: [] };
    case 'country':
      return { synonyms: COUNTRY_SYNONYMS[record.address.country] ?? [], avoid: [] };
    case 'gender':
      return { synonyms: GENDER_SYNONYMS[record.gender], avoid: GENDER_AVOID };
    default:
      return NO_CHOICE;
  }
}

const LOWER = 'abcdefghijkmnopqrstuvwxyz';
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const DIGITS = '23456789';
const SYMBOLS = '!#$%&*+-=?@_';
export const PASSWORD_LENGTH = 12;

/**
 * The record's password, rendered from its seed: 12 characters (or `length`)
 * with at least one lowercase, uppercase, digit and symbol. Look-alikes
 * (l/1, O/0, I) are left out so a tester can retype it.
 */
export function passwordFrom(seed: number, length = PASSWORD_LENGTH): string {
  return passwordsFrom(seed, length, 1)[0] ?? '';
}

/**
 * `count` seeded passwords of `length`, drawn one after another from the
 * seed's stream: the first is `passwordFrom(seed, length)`, the rest are
 * further attempts for a page whose `pattern` the first does not meet.
 */
export function passwordsFrom(seed: number, length: number, count: number): string[] {
  const rng = createRng(seed);
  const char = (pool: string): string => pool.charAt(rng.int(0, pool.length - 1));
  const all = LOWER + UPPER + DIGITS + SYMBOLS;
  const passwords: string[] = [];
  for (let attempt = 0; attempt < count; attempt++) {
    // Every class first, so a short password still has as many as fit.
    const chars = [char(LOWER), char(UPPER), char(DIGITS), char(SYMBOLS)].slice(0, length);
    while (chars.length < length) chars.push(char(all));
    // Fisher–Yates, so the guaranteed classes are not always up front.
    for (let i = chars.length - 1; i > 0; i--) {
      const j = rng.int(0, i);
      [chars[i], chars[j]] = [chars[j] ?? '', chars[i] ?? ''];
    }
    passwords.push(chars.join(''));
  }
  return passwords;
}
