import { describe, expect, it } from 'vitest';
import { hepburn, isKatakana, toHiragana } from './kana';

describe('toHiragana', () => {
  it('shifts full-width katakana to hiragana and leaves everything else alone', () => {
    expect(toHiragana('ヤマダ　タロウ')).toBe('やまだ　たろう');
    expect(toHiragana('キョウコ')).toBe('きょうこ');
    expect(toHiragana('ヴ')).toBe('ゔ');
    expect(toHiragana('ラーメン1-2')).toBe('らーめん1-2');
  });
});

describe('isKatakana', () => {
  it('accepts full-width katakana and the long-vowel mark only', () => {
    expect(isKatakana('サトウ')).toBe(true);
    expect(isKatakana('ヴィーナス')).toBe(true);
    expect(isKatakana('さとう')).toBe(false);
    expect(isKatakana('ｻﾄｳ')).toBe(false);
    expect(isKatakana('サトウ ')).toBe(false);
    expect(isKatakana('')).toBe(false);
  });
});

describe('hepburn (passport style, no long vowels)', () => {
  it.each([
    // Plain syllables and digraphs.
    ['ヤマダ', 'yamada'],
    ['タロウ', 'taro'],
    ['シミズ', 'shimizu'],
    ['チヒロ', 'chihiro'],
    ['ツバサ', 'tsubasa'],
    ['フジ', 'fuji'],
    ['キョウコ', 'kyoko'],
    ['リュウジ', 'ryuji'],
    ['ジュン', 'jun'],
    ['チャコ', 'chako'],
    // Long vowels are dropped: ou → o, oo → o, yuu → yu.
    ['サトウ', 'sato'],
    ['オオノ', 'ono'],
    ['トオル', 'toru'],
    ['ユウタ', 'yuta'],
    ['ユウイチ', 'yuichi'],
    ['フウタ', 'futa'],
    ['クウ', 'ku'],
    ['コウイチ', 'koichi'],
    ['ショウ', 'sho'],
    ['ショウウン', 'shoun'],
    ['ラーメン', 'ramen'],
    // A ウ that starts the next word part is kept.
    ['イノウエ', 'inoue'],
    ['マツウラ', 'matsuura'],
    // Sokuon doubles the next consonant; before ch it is t.
    ['ハットリ', 'hattori'],
    ['ホッチ', 'hotchi'],
    ['イッセイ', 'issei'],
    // ン is m before b, m and p, otherwise n, never with an apostrophe.
    ['ホンマ', 'homma'],
    ['ナンバ', 'namba'],
    ['シンイチ', 'shinichi'],
    ['ケンタ', 'kenta'],
    ['ジュンヤ', 'junya'],
    // Particles of foreign sounds.
    ['ヴィ', 'vi'],
    ['ウィル', 'wiru'],
    ['ウェ', 'we'],
    ['ティナ', 'tina'],
    ['フェ', 'fe'],
    ['ヲ', 'o'],
    ['ヂ', 'ji'],
    ['ヅ', 'zu'],
  ])('%s → %s', (kana, want) => {
    expect(hepburn(kana)).toBe(want);
  });

  it('throws on text that is not katakana, so bad data cannot slip into an email', () => {
    expect(() => hepburn('さとう')).toThrow(/katakana/);
  });
});
