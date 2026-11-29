import * as v from 'valibot';
import { FULL_WIDTH_SPACE, KATAKANA_PATTERN } from './kana';
import { MAX_SEED } from './prng';
import { parseWith } from './parse';

/**
 * The person record: one internally consistent fake identity, built once per
 * fill by the service worker and sent to every frame. It holds canonical
 * values only (full-width katakana, hyphenated zip and phone); per-field
 * rendering happens in the content script's format step. EN and JA records
 * share the account fields and differ in name, phone, address and company.
 */

export const SeedSchema = v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(MAX_SEED));

const NonEmpty = v.pipe(v.string(), v.trim(), v.nonEmpty());

/** `YYYY-MM-DD`, a real calendar date. */
const IsoDateSchema = v.pipe(
  v.string(),
  v.isoDate(),
  v.check((value) => {
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
  }, 'not a calendar date'),
);

export const MIN_AGE = 20;
export const MAX_AGE = 65;

/** NANP fictional range: `NXX-555-0100` … `NXX-555-0199`. */
export const EN_PHONE_PATTERN = /^[2-9]\d{2}-555-01\d{2}$/;

/** Full-width katakana, e.g. a reading. */
export const KatakanaSchema = v.pipe(v.string(), v.regex(KATAKANA_PATTERN));
const Katakana = KatakanaSchema;
/** Two katakana readings joined by a full-width space (U+3000): ヤマダ + タロウ. */
const KatakanaFull = v.pipe(
  v.string(),
  v.check((full) => {
    const parts = full.split(FULL_WIDTH_SPACE);
    return parts.length === 2 && parts.every((part) => KATAKANA_PATTERN.test(part));
  }, 'not two katakana readings joined by a full-width space'),
);

/** JIS X 0401 prefecture code. */
export const PrefectureCodeSchema = v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(47));
/** Capitalised passport-Hepburn romaji: `Sato`. */
const Romaji = v.pipe(v.string(), v.regex(/^[A-Z][a-z]+$/));

/** Mobile, MIC plan: `0[789]0-CDEF-GHJK`, 11 digits, C ≠ 0. */
export const JA_MOBILE_PATTERN = /^0[789]0-[1-9]\d{3}-\d{4}$/;
/** Landline, MIC plan: `0` + area code + local exchange (6 digits together) + 4-digit subscriber. */
export const JA_LANDLINE_PATTERN = /^(?=[\d-]{12}$)0\d{1,4}-[2-9]\d{0,3}-\d{4}$/;

/** Fields every locale's record has. */
const COMMON = {
  /** The seed that reproduces this record; shown in the fill report. */
  seed: SeedSchema,
  /** Fixed by the name; never a third value. */
  gender: v.picklist(['male', 'female']),
  birthdate: IsoDateSchema,
  /** Derived from `birthdate` on the day the record was built. */
  age: v.pipe(v.number(), v.integer(), v.minValue(MIN_AGE), v.maxValue(MAX_AGE)),
  /** `{given}.{family}{2 digits}@example.com|jp`, from the (romaji) name. */
  email: v.pipe(v.string(), v.email()),
  /** `{given}{family initial}{2–3 digits}`, or a record override's value. */
  username: NonEmpty,
  /** The password is rendered per field from this seed, never stored. */
  passwordSeed: SeedSchema,
};

// ---------------------------------------------------------------- EN

export const PersonNameSchema = v.object({
  given: NonEmpty,
  family: NonEmpty,
  /** EN: "Given Family". */
  full: NonEmpty,
});

export const AddressSchema = v.object({
  /** 5-digit ZIP whose prefix belongs to `stateCode`. */
  zip: v.pipe(v.string(), v.regex(/^\d{5}$/)),
  /** Region-level division: the US state's name. */
  state: NonEmpty,
  /** USPS two-letter state code. */
  stateCode: v.pipe(v.string(), v.regex(/^[A-Z]{2}$/)),
  city: NonEmpty,
  /** Address line 1: house number and street. */
  street: NonEmpty,
  /** Address line 2 (apartment, suite, building); absent when there is none. */
  building: v.optional(NonEmpty),
  country: NonEmpty,
});

export const CompanySchema = v.object({
  name: NonEmpty,
  department: NonEmpty,
  jobTitle: NonEmpty,
});

export const EnRecordSchema = v.object({
  locale: v.literal('en'),
  ...COMMON,
  name: PersonNameSchema,
  /** `EN_PHONE_PATTERN`, or a record override's value. */
  phone: NonEmpty,
  address: AddressSchema,
  company: CompanySchema,
});
export type EnRecord = v.InferOutput<typeof EnRecordSchema>;

// ---------------------------------------------------------------- JA

export const JaNameSchema = v.object({
  family: NonEmpty,
  given: NonEmpty,
  /** Family first, then given, joined by a full-width space (U+3000). */
  full: NonEmpty,
  /** Full-width katakana readings; hiragana is derived in the format step. */
  kana: v.object({ family: Katakana, given: Katakana, full: KatakanaFull }),
  /** Passport Hepburn without long vowels; `full` is "Given Family". */
  romaji: v.object({ family: Romaji, given: Romaji, full: NonEmpty }),
});

export const JaAddressSchema = v.object({
  /** `123-4567`, the Japan Post code of `town`. */
  zip: v.pipe(v.string(), v.regex(/^\d{3}-\d{4}$/)),
  prefecture: NonEmpty,
  prefectureKana: Katakana,
  /** JIS X 0401 code. */
  prefectureCode: PrefectureCodeSchema,
  city: NonEmpty,
  cityKana: Katakana,
  town: NonEmpty,
  townKana: Katakana,
  /** The generated 番地: `1丁目2-3` or `12-3`. */
  block: v.pipe(v.string(), v.regex(/^(?:\d+丁目)?\d+-\d+$/)),
  /** Building and room; absent when there is none. */
  building: v.optional(NonEmpty),
  country: NonEmpty,
});

export const JaCompanySchema = v.object({
  name: NonEmpty,
  kana: Katakana,
  department: NonEmpty,
  jobTitle: NonEmpty,
});

export const JaRecordSchema = v.object({
  locale: v.literal('ja'),
  ...COMMON,
  name: JaNameSchema,
  /** The mobile number (`JA_MOBILE_PATTERN`, or a record override's value): what an untyped phone field gets. */
  phone: NonEmpty,
  /** Landline whose area code belongs to the address's prefecture. */
  landline: v.pipe(v.string(), v.regex(JA_LANDLINE_PATTERN)),
  address: JaAddressSchema,
  company: JaCompanySchema,
});
export type JaRecord = v.InferOutput<typeof JaRecordSchema>;

export const PersonRecordSchema = v.variant('locale', [EnRecordSchema, JaRecordSchema]);
export type PersonRecord = v.InferOutput<typeof PersonRecordSchema>;

export function parsePersonRecord(input: unknown): PersonRecord | undefined {
  return parseWith(PersonRecordSchema, input);
}
