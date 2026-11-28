import { describe, expect, it } from 'vitest';
import { toFullWidthAscii, toHalfWidthAscii, toHalfWidthKatakana } from './width';

describe('toHalfWidthKatakana', () => {
  it('maps plain katakana and the long-vowel mark', () => {
    expect(toHalfWidthKatakana('サトウ')).toBe('ｻﾄｳ');
    expect(toHalfWidthKatakana('ルーシー')).toBe('ﾙｰｼｰ');
  });

  it('splits voiced and semi-voiced kana into base + mark', () => {
    expect(toHalfWidthKatakana('ガッコウ')).toBe('ｶﾞｯｺｳ');
    expect(toHalfWidthKatakana('パン')).toBe('ﾊﾟﾝ');
    expect(toHalfWidthKatakana('ヴィ')).toBe('ｳﾞｨ');
  });

  it('writes kana with no half-width form as the nearest one', () => {
    expect(toHalfWidthKatakana('ヶヵヮヰヱ')).toBe('ｹｶﾜｲｴ');
  });

  it('turns the full-width space into an ASCII space and leaves other text alone', () => {
    expect(toHalfWidthKatakana('サトウ　ユウタ')).toBe('ｻﾄｳ ﾕｳﾀ');
    expect(toHalfWidthKatakana('東京AB')).toBe('東京AB');
    expect(toHalfWidthKatakana('がっこう')).toBe('がっこう');
  });
});

describe('toFullWidthAscii / toHalfWidthAscii', () => {
  it('round-trips ASCII digits, letters, hyphens and spaces', () => {
    expect(toFullWidthAscii('090-1234 Ab')).toBe('０９０－１２３４　Ａｂ');
    expect(toHalfWidthAscii('０９０－１２３４　Ａｂ')).toBe('090-1234 Ab');
  });

  it('leaves kana and kanji alone', () => {
    expect(toFullWidthAscii('丸の内1丁目')).toBe('丸の内１丁目');
    expect(toHalfWidthAscii('サンハイツ')).toBe('サンハイツ');
  });
});
