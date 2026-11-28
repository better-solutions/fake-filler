/**
 * Parsers for the two upstream JA sources, shared by the curation step
 * (full upstream files → vendored subsets in `data/ja/`) and the build-time
 * conversion (vendored subsets → typed JSON in `src/generate/ja/data/`).
 * Imports keep their `.ts` extension so `curate.ts` runs under plain Node.
 */
import { isKatakana, toHiragana } from '../../src/shared/kana.ts';

/** One gimei `names.yml` row: `[kanji, hiragana, katakana, romaji]`. */
export interface GimeiName {
  kanji: string;
  hiragana: string;
  katakana: string;
  romaji: string;
  /** The row exactly as it appears in the YAML, for vendoring. */
  line: string;
}

export interface GimeiNames {
  male: GimeiName[];
  female: GimeiName[];
  family: GimeiName[];
}

type Section = keyof GimeiNames;

/**
 * Parse gimei's `names.yml`. Its shape is fixed and flat (three lists of
 * four-string flow sequences), so a line parser does instead of a YAML
 * dependency; anything unexpected throws.
 */
export function parseGimeiNames(yaml: string): GimeiNames {
  const names: GimeiNames = { male: [], female: [], family: [] };
  let section: Section | undefined;
  for (const raw of yaml.split(/\r?\n/)) {
    const line = raw.trimEnd();
    if (line === '' || line.trimStart().startsWith('#')) continue;
    if (line === 'first_name:') continue;
    if (line === '  male:') section = 'male';
    else if (line === '  female:') section = 'female';
    else if (line === 'last_name:') section = 'family';
    else {
      const row = ROW.exec(line);
      if (row === null || section === undefined)
        throw new Error(`names.yml: unexpected line: ${line}`);
      const [, kanji = '', hiragana = '', katakana = '', romaji = ''] = row;
      names[section].push({ kanji, hiragana, katakana, romaji, line });
    }
  }
  return names;
}

const ROW = /^\s+- \['([^']+)', '([^']+)', '([^']+)', '([^']+)'\]$/;

/** One row of Japan Post's `utf_ken_all.csv` (one record per line, UTF-8). */
export interface KenAllRow {
  /** 5-digit JIS municipality code; its first two digits are the prefecture code. */
  jis: string;
  zip: string;
  prefectureKana: string;
  cityKana: string;
  townKana: string;
  prefecture: string;
  city: string;
  town: string;
  /** Flag: one town has several postal codes. */
  townHasSeveralZips: boolean;
  /** Flag: the town is divided into 丁目. */
  hasChome: boolean;
  /** The row exactly as it appears in the CSV, for vendoring. */
  line: string;
}

const KEN_ALL_COLUMNS = 15;

export function parseKenAll(csv: string): KenAllRow[] {
  return csv
    .split(/\r?\n/)
    .filter((line) => line !== '')
    .map((line) => {
      const cells = line.split(',').map((cell) => cell.replace(/^"(.*)"$/, '$1'));
      if (cells.length !== KEN_ALL_COLUMNS) throw new Error(`utf_ken_all.csv: bad row: ${line}`);
      const [jis = '', , zip = '', prefectureKana = '', cityKana = '', townKana = ''] = cells;
      const [prefecture = '', city = '', town = '', several = '', , chome = ''] = cells.slice(6);
      return {
        jis,
        zip,
        prefectureKana,
        cityKana,
        townKana,
        prefecture,
        city,
        town,
        townHasSeveralZips: several === '1',
        hasChome: chome === '1',
        line,
      };
    });
}

/**
 * Town values that are not a place name: Japan Post's placeholders for
 * "anything not listed", whole-municipality rows, 番地/地割 ranges and
 * bracketed building or block qualifiers.
 */
const PLACEHOLDER_TOWN = [
  /以下に掲載がない場合/,
  /の次に番地がくる場合/,
  /一円$/,
  /[（）()「」〔〕、～〜・]/,
  /地割/,
  /番地/,
  /丁目/,
  /[0-9０-９]/,
];

/**
 * A row a fake address can be built from: a real, named town whose postal
 * code belongs to that town alone and whose readings are plain katakana.
 */
export function isUsableTown(row: KenAllRow): boolean {
  if (row.town === '' || PLACEHOLDER_TOWN.some((pattern) => pattern.test(row.town))) return false;
  if (row.townHasSeveralZips) return false;
  if (!/^\d{7}$/.test(row.zip) || !/^\d{5}$/.test(row.jis)) return false;
  return [row.prefectureKana, row.cityKana, row.townKana].every(isKatakana);
}

/** A gimei row whose readings are plain katakana and agree with each other. */
export function isUsableName(name: GimeiName): boolean {
  return isKatakana(name.katakana) && toHiragana(name.katakana) === name.hiragana;
}
