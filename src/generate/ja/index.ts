import { FULL_WIDTH_SPACE, hepburn } from '../../shared/kana';
import { prefectureByCode } from '../../shared/prefectures';
import { MAX_SEED, type Rng } from '../../shared/prng';
import type { JaRecord } from '../../shared/record';
import { ageOn, digits, drawBirthdate, pad } from '../common';
import { jaAddresses, jaNames, type NameRow } from './data';

/**
 * The JA person: a gimei name (kanji with its own reading, which also fixes
 * the gender), one Japan Post town row (zip, prefecture, city and town tied
 * together) plus a generated 番地 and optional building, MIC-plan phones with
 * the landline in the address's prefecture, and romaji, email and username
 * spelled from the reading. No faker: every value comes from the dataset or
 * the patterns below.
 */
export function generateJa(seed: number, rng: Rng, today: Date): JaRecord {
  const names = jaNames();
  const { cities, towns } = jaAddresses();

  const gender = rng.pick(['male', 'female'] as const);
  const [given, givenKana] = rng.pick(names[gender]);
  const [family, familyKana] = rng.pick(names.family);
  const givenRomaji = hepburn(givenKana);
  const familyRomaji = hepburn(familyKana);

  const birthdate = drawBirthdate(rng, today);

  const [zip, cityIndex, town, townKana, hasChome] = rng.pick(towns);
  const [prefectureCode, city, cityKana] = cities[cityIndex] ?? cities[0];
  const prefecture = prefectureByCode(prefectureCode);
  if (prefecture === undefined)
    throw new Error(`JA data: unknown prefecture ${String(prefectureCode)}`);

  return {
    locale: 'ja',
    seed,
    name: {
      family,
      given,
      full: `${family}${FULL_WIDTH_SPACE}${given}`,
      kana: {
        family: familyKana,
        given: givenKana,
        full: `${familyKana}${FULL_WIDTH_SPACE}${givenKana}`,
      },
      romaji: {
        family: capitalise(familyRomaji),
        given: capitalise(givenRomaji),
        full: `${capitalise(givenRomaji)} ${capitalise(familyRomaji)}`,
      },
    },
    gender,
    birthdate,
    age: ageOn(birthdate, today),
    email: `${givenRomaji}.${familyRomaji}${digits(rng, 2)}@example.jp`,
    username: `${givenRomaji}${familyRomaji.charAt(0)}${digits(rng, rng.int(2, 3))}`,
    phone: mobile(rng),
    landline: landline(rng, prefecture.areaCode),
    address: {
      zip: `${zip.slice(0, 3)}-${zip.slice(3)}`,
      prefecture: prefecture.kanji,
      prefectureKana: prefecture.kana,
      prefectureCode,
      city,
      cityKana,
      town,
      townKana,
      block: block(rng, hasChome === 1),
      ...buildingOf(rng),
      country: '日本',
    },
    company: company(rng, rng.pick(names.family)),
    passwordSeed: rng.int(0, MAX_SEED),
  };
}

/** Voice mobile, MIC plan: `0[789]0-CDEF-GHJK`, C ≠ 0. */
function mobile(rng: Rng): string {
  const prefix = rng.pick(['070', '080', '090'] as const);
  return `${prefix}-${String(rng.int(1, 9))}${digits(rng, 3)}-${digits(rng, 4)}`;
}

/**
 * Landline, MIC plan: the area code (with its `0`) and the local exchange
 * make 6 digits, then a 4-digit subscriber number. Exchanges start 2–9.
 */
function landline(rng: Rng, areaCode: string): string {
  const exchangeLength = 6 - areaCode.length;
  const exchange = `${String(rng.int(2, 9))}${digits(rng, exchangeLength - 1)}`;
  return `${areaCode}-${exchange}-${digits(rng, 4)}`;
}

/** 番地: `N丁目N-N` where the town has 丁目, else `N-N`. */
function block(rng: Rng, hasChome: boolean): string {
  const rest = `${String(rng.int(1, 30))}-${String(rng.int(1, 20))}`;
  return hasChome ? `${String(rng.int(1, 5))}丁目${rest}` : rest;
}

const BUILDING_STEMS = ['グリーン', 'サン', 'パーク', 'リバー', 'セントラル', 'ローズ'] as const;
const BUILDING_KINDS = ['ハイツ', 'コーポ', 'マンション', 'レジデンス', 'メゾン'] as const;

/** Half of the people live in a named building: `サンハイツ 203`. */
function buildingOf(rng: Rng): { building?: string } {
  if (rng.next() < 0.5) return {};
  const room = `${String(rng.int(1, 9))}${pad(rng.int(1, 12), 2)}`;
  return { building: `${rng.pick(BUILDING_STEMS)}${rng.pick(BUILDING_KINDS)} ${room}` };
}

type Reading = readonly [kanji: string, kana: string];

const INDUSTRIES: readonly [Reading, ...Reading[]] = [
  ['商事', 'ショウジ'],
  ['工業', 'コウギョウ'],
  ['電機', 'デンキ'],
  ['物産', 'ブッサン'],
  ['建設', 'ケンセツ'],
  ['製作所', 'セイサクショ'],
  ['技研', 'ギケン'],
  ['システム', 'システム'],
];

/** Legal forms, and whether they precede (前株) or follow (後株) the name. */
const FORMS: readonly [
  readonly [Reading, 'before' | 'after'],
  ...(readonly [Reading, 'before' | 'after'])[],
] = [
  [['株式会社', 'カブシキガイシャ'], 'before'],
  [['株式会社', 'カブシキガイシャ'], 'after'],
  [['有限会社', 'ユウゲンガイシャ'], 'before'],
  [['合同会社', 'ゴウドウガイシャ'], 'after'],
];

const DEPARTMENTS = [
  '営業部',
  '総務部',
  '経理部',
  '人事部',
  '開発部',
  '企画部',
  '情報システム部',
  '広報部',
] as const;
const JOB_TITLES = ['部長', '課長', '係長', '主任', '担当'] as const;

/** `{form}{family-name stem}{industry}` with the matching reading: 株式会社山田商事 / カブシキガイシャヤマダショウジ. */
function company(rng: Rng, [stem, stemKana]: NameRow): JaRecord['company'] {
  const [industry, industryKana] = rng.pick(INDUSTRIES);
  const [[form, formKana], position] = rng.pick(FORMS);
  const name = `${stem}${industry}`;
  const kana = `${stemKana}${industryKana}`;
  return {
    name: position === 'before' ? `${form}${name}` : `${name}${form}`,
    kana: position === 'before' ? `${formKana}${kana}` : `${kana}${formKana}`,
    department: rng.pick(DEPARTMENTS),
    jobTitle: rng.pick(JOB_TITLES),
  };
}

function capitalise(romaji: string): string {
  return romaji.charAt(0).toUpperCase() + romaji.slice(1);
}
