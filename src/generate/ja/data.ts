import * as v from 'valibot';
import { KatakanaSchema, PrefectureCodeSchema } from '../../shared/record';
import addressesJson from './data/addresses.json';
import namesJson from './data/names.json';

/**
 * The bundled JA dataset: a curated subset of gimei's names and of Japan
 * Post's postal-code data, converted from `data/ja/` at build time
 * (`scripts/ja-data/convert.ts`). Every row ties its readings to its kanji,
 * and every town row ties its postal code to its city and prefecture, so a
 * record built from one row is consistent by construction.
 */

const Kanji = v.pipe(v.string(), v.nonEmpty(), v.regex(/^\S+$/));
const Katakana = KatakanaSchema;

function nonEmptyList<T extends v.GenericSchema>(item: T) {
  return v.tupleWithRest([item], item);
}

/** `[kanji, katakana]`: hiragana and romaji are derived from the katakana. */
export const NameRowSchema = v.tuple([Kanji, Katakana]);
export type NameRow = v.InferOutput<typeof NameRowSchema>;

export const NamesDataSchema = v.object({
  /** Where the rows come from (repository, revision, licence). */
  source: v.string(),
  male: nonEmptyList(NameRowSchema),
  female: nonEmptyList(NameRowSchema),
  family: nonEmptyList(NameRowSchema),
});
export type NamesData = v.InferOutput<typeof NamesDataSchema>;

/** `[prefectureCode, kanji, katakana]`. */
export const CityRowSchema = v.tuple([PrefectureCodeSchema, Kanji, Katakana]);

/** `[zip7, cityIndex, kanji, katakana, hasChome]`. */
export const TownRowSchema = v.tuple([
  v.pipe(v.string(), v.regex(/^\d{7}$/)),
  v.pipe(v.number(), v.integer(), v.minValue(0)),
  Kanji,
  Katakana,
  v.picklist([0, 1]),
]);
export type TownRow = v.InferOutput<typeof TownRowSchema>;

export const AddressDataSchema = v.pipe(
  v.object({
    source: v.string(),
    cities: nonEmptyList(CityRowSchema),
    towns: nonEmptyList(TownRowSchema),
  }),
  v.check(
    ({ cities, towns }) => towns.every(([, city]) => city < cities.length),
    'a town points past the city table',
  ),
);
export type AddressData = v.InferOutput<typeof AddressDataSchema>;

let names: NamesData | undefined;
let addresses: AddressData | undefined;

/** The bundled names, parsed once per service-worker lifetime. */
export function jaNames(): NamesData {
  names ??= v.parse(NamesDataSchema, namesJson);
  return names;
}

/** The bundled addresses, parsed once per service-worker lifetime. */
export function jaAddresses(): AddressData {
  addresses ??= v.parse(AddressDataSchema, addressesJson);
  return addresses;
}
