import { readFileSync, writeFileSync } from 'node:fs';
import * as v from 'valibot';
import {
  AddressDataSchema,
  NamesDataSchema,
  type AddressData,
  type NameRow,
  type NamesData,
} from '../../src/generate/ja/data';
import { prefectureByCode } from '../../src/shared/prefectures';
import {
  isUsableName,
  isUsableTown,
  parseGimeiNames,
  parseKenAll,
  type GimeiName,
} from './sources';

/**
 * Build-time conversion: the vendored subsets in `data/ja/` → the typed JSON
 * the service worker bundles. Runs before every `wxt build` and is checked
 * for freshness by the node suite; the output is validated by the same
 * valibot schemas the service worker parses it with.
 */

export interface JaData {
  names: NamesData;
  addresses: AddressData;
}

export interface JaSources {
  namesYml: string;
  kenAllCsv: string;
  sources: { names: string; addresses: string };
}

const SourcesSchema = v.object({ names: v.string(), addresses: v.string() });

const DATA_DIR = new URL('../../data/ja/', import.meta.url);
const OUT_DIR = new URL('../../src/generate/ja/data/', import.meta.url);

export function readJaSources(): JaSources {
  return {
    namesYml: readFileSync(new URL('gimei-names.subset.yml', DATA_DIR), 'utf8'),
    kenAllCsv: readFileSync(new URL('utf_ken_all.subset.csv', DATA_DIR), 'utf8'),
    sources: v.parse(
      SourcesSchema,
      JSON.parse(readFileSync(new URL('sources.json', DATA_DIR), 'utf8')),
    ),
  };
}

export function convertJaData({ namesYml, kenAllCsv, sources }: JaSources): JaData {
  const gimei = parseGimeiNames(namesYml);
  const names = v.parse(NamesDataSchema, {
    source: sources.names,
    male: gimei.male.map(nameRow),
    female: gimei.female.map(nameRow),
    family: gimei.family.map(nameRow),
  });

  const cities: [number, string, string][] = [];
  const cityIndex = new Map<string, number>();
  const towns = parseKenAll(kenAllCsv).map((row) => {
    if (!isUsableTown(row)) throw new Error(`utf_ken_all subset: unusable town: ${row.line}`);
    const code = Number(row.jis.slice(0, 2));
    const prefecture = prefectureByCode(code);
    if (prefecture?.kanji !== row.prefecture || prefecture.kana !== row.prefectureKana) {
      throw new Error(`utf_ken_all subset: prefecture ${String(code)} mismatch: ${row.line}`);
    }
    let city = cityIndex.get(row.jis);
    if (city === undefined) {
      city = cities.length;
      cityIndex.set(row.jis, city);
      cities.push([code, row.city, row.cityKana]);
    }
    return [row.zip, city, row.town, row.townKana, row.hasChome ? 1 : 0];
  });
  const addresses = v.parse(AddressDataSchema, { source: sources.addresses, cities, towns });
  return { names, addresses };
}

function nameRow(name: GimeiName): NameRow {
  if (!isUsableName(name)) throw new Error(`names subset: unusable row: ${name.line}`);
  return [name.kanji, name.katakana];
}

/** JSON with one table row per line, so data refreshes diff readably. */
export function serialize(data: NamesData | AddressData): string {
  const body = Object.entries(data).map(([key, value]) => {
    const json = Array.isArray(value)
      ? `[\n${value.map((row) => `    ${JSON.stringify(row)}`).join(',\n')}\n  ]`
      : JSON.stringify(value);
    return `  ${JSON.stringify(key)}: ${json}`;
  });
  return `{\n${body.join(',\n')}\n}\n`;
}

/** Regenerate `src/generate/ja/data/*.json` from `data/ja/`. */
export function writeJaData(): void {
  const { names, addresses } = convertJaData(readJaSources());
  writeFileSync(new URL('names.json', OUT_DIR), serialize(names));
  writeFileSync(new URL('addresses.json', OUT_DIR), serialize(addresses));
}
