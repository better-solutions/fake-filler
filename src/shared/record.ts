import * as v from 'valibot';
import { MAX_SEED } from './prng';
import { parseWith } from './parse';

/**
 * The person record: one internally consistent fake identity, built once per
 * fill by the service worker and sent to every frame. It holds canonical
 * values only; per-field rendering happens in the content script's format step.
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

export const PersonRecordSchema = v.object({
  locale: v.literal('en'),
  /** The seed that reproduces this record; shown in the fill report. */
  seed: SeedSchema,
  name: PersonNameSchema,
  /** Fixed by the name; never a third value. */
  gender: v.picklist(['male', 'female']),
  birthdate: IsoDateSchema,
  /** Derived from `birthdate` on the day the record was built. */
  age: v.pipe(v.number(), v.integer(), v.minValue(MIN_AGE), v.maxValue(MAX_AGE)),
  email: v.pipe(v.string(), v.email()),
  username: v.pipe(v.string(), v.regex(/^[a-z]+\d{2,3}$/)),
  phone: v.pipe(v.string(), v.regex(EN_PHONE_PATTERN)),
  address: AddressSchema,
  company: CompanySchema,
  /** The password is rendered per field from this seed, never stored. */
  passwordSeed: SeedSchema,
});
export type PersonRecord = v.InferOutput<typeof PersonRecordSchema>;

export function parsePersonRecord(input: unknown): PersonRecord | undefined {
  return parseWith(PersonRecordSchema, input);
}
