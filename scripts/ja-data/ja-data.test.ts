import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createRng } from '../../src/shared/prng';
import { convertJaData, readJaSources, serialize } from './convert';
import { curate, sample } from './curate-core';
import { isUsableName, isUsableTown, parseGimeiNames, parseKenAll } from './sources';

function kenAllLine(town: string, townKana: string, flags = '0,0,0,0,0,0'): string {
  return `13101,"100  ","1000005","トウキョウト","チヨダク","${townKana}","東京都","千代田区","${town}",${flags}`;
}

describe('parseKenAll', () => {
  it('reads one record per line with its flags', () => {
    const [row] = parseKenAll(`${kenAllLine('丸の内', 'マルノウチ', '0,0,1,0,0,0')}\r\n`);
    expect(row).toMatchObject({
      jis: '13101',
      zip: '1000005',
      prefecture: '東京都',
      prefectureKana: 'トウキョウト',
      city: '千代田区',
      cityKana: 'チヨダク',
      town: '丸の内',
      townKana: 'マルノウチ',
      townHasSeveralZips: false,
      hasChome: true,
    });
  });

  it('rejects a row with the wrong number of columns', () => {
    expect(() => parseKenAll('13101,"1000005"')).toThrow(/bad row/);
  });
});

describe('isUsableTown: placeholder town rows are filtered', () => {
  it.each([
    ['以下に掲載がない場合', 'イカニケイサイガナイバアイ'],
    ['千代田区一円', 'チヨダクイチエン'],
    ['大通西（１～１９丁目）', 'オオドオリニシ'],
    ['大手町ＪＡビル（地階・階層不明）', 'オオテマチジェイエイビル'],
    ['軽米町の次に番地がくる場合', 'カルマイマチノツギニバンチガクルバアイ'],
    ['第１地割', 'ダイ1チワリ'],
    ['５番地', 'ゴバンチ'],
    ['旭町３丁目', 'アサヒマチ3チョウメ'],
    ['', ''],
  ])('drops %s', (town, kana) => {
    const [row] = parseKenAll(kenAllLine(town, kana));
    expect(row && isUsableTown(row)).toBe(false);
  });

  it('drops towns that span several postal codes', () => {
    const [row] = parseKenAll(kenAllLine('丸の内', 'マルノウチ', '1,0,0,0,0,0'));
    expect(row && isUsableTown(row)).toBe(false);
  });

  it('keeps a named town with katakana readings', () => {
    const [row] = parseKenAll(kenAllLine('丸の内', 'マルノウチ'));
    expect(row && isUsableTown(row)).toBe(true);
  });
});

describe('parseGimeiNames', () => {
  const yaml = [
    'first_name:',
    '  male:',
    "    - ['太郎', 'たろう', 'タロウ', 'Tarou']",
    '  female:',
    "    - ['花子', 'はなこ', 'ハナコ', 'Hanako']",
    'last_name:',
    "  - ['佐藤', 'さとう', 'サトウ', 'Satou']",
    "  - ['鈴木', 'すずき', 'スズキ', 'Suzuki']",
  ].join('\n');

  it('splits the three lists', () => {
    const names = parseGimeiNames(yaml);
    expect(names.male.map((n) => n.kanji)).toEqual(['太郎']);
    expect(names.female.map((n) => n.katakana)).toEqual(['ハナコ']);
    expect(names.family.map((n) => n.romaji)).toEqual(['Satou', 'Suzuki']);
  });

  it('throws on a line it does not understand', () => {
    expect(() => parseGimeiNames(`${yaml}\n  oops: 1`)).toThrow(/unexpected line/);
  });

  it('drops rows whose hiragana is not the katakana', () => {
    const row = {
      kanji: '太郎',
      hiragana: 'じろう',
      katakana: 'タロウ',
      romaji: 'Tarou',
      line: '',
    };
    expect(isUsableName(row)).toBe(false);
    expect(isUsableName({ ...row, hiragana: 'たろう' })).toBe(true);
  });
});

describe('curate', () => {
  it('samples without replacement and keeps the original order', () => {
    const picked = sample([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 4, createRng(1));
    expect(picked).toHaveLength(4);
    expect(new Set(picked).size).toBe(4);
    expect([...picked].sort((a, b) => a - b)).toEqual(picked);
    expect(sample([1, 2], 4, createRng(1))).toEqual([1, 2]);
  });

  it('keeps only usable rows, verbatim', () => {
    const yaml = [
      'first_name:',
      '  male:',
      "    - ['太郎', 'たろう', 'タロウ', 'Tarou']",
      '  female:',
      "    - ['花子', 'はなこ', 'ハナコ', 'Hanako']",
      'last_name:',
      "  - ['佐藤', 'さとう', 'サトウ', 'Satou']",
    ].join('\n');
    const csv = [
      kenAllLine('以下に掲載がない場合', 'イカニケイサイガナイバアイ'),
      kenAllLine('丸の内', 'マルノウチ'),
    ].join('\r\n');
    const subsets = curate(yaml, csv, createRng(1));
    expect(subsets.counts).toEqual({ names: 3, towns: 1 });
    expect(subsets.kenAllCsv).toBe(`${kenAllLine('丸の内', 'マルノウチ')}\r\n`);
    expect(parseGimeiNames(subsets.namesYml).family.map((n) => n.kanji)).toEqual(['佐藤']);
  });
});

describe('convertJaData', () => {
  const sources = readJaSources();
  const data = convertJaData(sources);

  it('covers both sexes, family names and all 47 prefectures', () => {
    expect(data.names.male.length).toBeGreaterThan(500);
    expect(data.names.female.length).toBeGreaterThan(500);
    expect(data.names.family.length).toBeGreaterThan(400);
    const prefectures = new Set(data.addresses.cities.map(([code]) => code));
    expect(prefectures.size).toBe(47);
  });

  it('records where the data comes from', () => {
    expect(data.names.source).toMatch(/gimei/);
    expect(data.addresses.source).toMatch(/Japan Post/);
  });

  it('rejects a subset row that is a placeholder town', () => {
    const bad = kenAllLine('以下に掲載がない場合', 'イカニケイサイガナイバアイ');
    expect(() => convertJaData({ ...sources, kenAllCsv: bad })).toThrow(/unusable town/);
  });

  it('rejects a row whose prefecture disagrees with the JIS code', () => {
    const bad = kenAllLine('丸の内', 'マルノウチ').replace('東京都', '大阪府');
    expect(() => convertJaData({ ...sources, kenAllCsv: bad })).toThrow(/mismatch/);
  });

  it('the bundled JSON is up to date with data/ja (run `pnpm build` to regenerate)', () => {
    const dir = new URL('../../src/generate/ja/data/', import.meta.url);
    expect(readFileSync(new URL('names.json', dir), 'utf8')).toBe(serialize(data.names));
    expect(readFileSync(new URL('addresses.json', dir), 'utf8')).toBe(serialize(data.addresses));
  });
});
