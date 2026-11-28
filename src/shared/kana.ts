/**
 * Kana helpers shared by `generate` (romaji for emails) and the format step
 * (hiragana renderings). Every reading in the person record is full-width
 * katakana; the other scripts are derived here, never stored.
 */

const KATAKANA_FIRST = 0x30a1; // ァ
const KATAKANA_LAST = 0x30f6; // ヶ
const HIRAGANA_OFFSET = 0x60;

/** U+3000, what JA full names and readings are joined with. */
export const FULL_WIDTH_SPACE = '\u3000';

/** Full-width katakana (and ー) only, at least one character. */
export const KATAKANA_PATTERN = /^[ァ-ヶー]+$/;

export function isKatakana(text: string): boolean {
  return KATAKANA_PATTERN.test(text);
}

/** Katakana → hiragana by the fixed code-point shift; other characters pass through. */
export function toHiragana(text: string): string {
  return text.replace(/[ァ-ヶ]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return code >= KATAKANA_FIRST && code <= KATAKANA_LAST
      ? String.fromCharCode(code - HIRAGANA_OFFSET)
      : ch;
  });
}

// prettier-ignore
const BASE: Readonly<Record<string, string>> = {
  ア: 'a', イ: 'i', ウ: 'u', エ: 'e', オ: 'o',
  カ: 'ka', キ: 'ki', ク: 'ku', ケ: 'ke', コ: 'ko',
  ガ: 'ga', ギ: 'gi', グ: 'gu', ゲ: 'ge', ゴ: 'go',
  サ: 'sa', シ: 'shi', ス: 'su', セ: 'se', ソ: 'so',
  ザ: 'za', ジ: 'ji', ズ: 'zu', ゼ: 'ze', ゾ: 'zo',
  タ: 'ta', チ: 'chi', ツ: 'tsu', テ: 'te', ト: 'to',
  ダ: 'da', ヂ: 'ji', ヅ: 'zu', デ: 'de', ド: 'do',
  ナ: 'na', ニ: 'ni', ヌ: 'nu', ネ: 'ne', ノ: 'no',
  ハ: 'ha', ヒ: 'hi', フ: 'fu', ヘ: 'he', ホ: 'ho',
  バ: 'ba', ビ: 'bi', ブ: 'bu', ベ: 'be', ボ: 'bo',
  パ: 'pa', ピ: 'pi', プ: 'pu', ペ: 'pe', ポ: 'po',
  マ: 'ma', ミ: 'mi', ム: 'mu', メ: 'me', モ: 'mo',
  ヤ: 'ya', ユ: 'yu', ヨ: 'yo',
  ラ: 'ra', リ: 'ri', ル: 'ru', レ: 're', ロ: 'ro',
  ワ: 'wa', ヰ: 'i', ヱ: 'e', ヲ: 'o', ヴ: 'vu',
  ァ: 'a', ィ: 'i', ゥ: 'u', ェ: 'e', ォ: 'o',
  ャ: 'ya', ュ: 'yu', ョ: 'yo', ヮ: 'wa', ヵ: 'ka', ヶ: 'ke',
};

const SMALL_Y = new Set(['ャ', 'ュ', 'ョ']);
const SMALL_VOWEL = new Set(['ァ', 'ィ', 'ゥ', 'ェ', 'ォ']);
/** Stems that take ャュョ without a `y`: sha, ju, cho. */
const PALATAL = new Set(['sh', 'ch', 'j']);

interface Mora {
  kana: string;
  romaji: string;
}

/**
 * Passport-style Hepburn for a katakana reading, lowercase and without long
 * vowels (サトウ → sato, オオノ → ono, ユウタ → yuta), the convention for
 * the record's romaji and email local parts. The readings carry no word
 * boundaries, so a ウ that is followed by エ/オ, or follows ツ, is kept as
 * its own vowel (イノウエ → inoue, マツウラ → matsuura).
 */
export function hepburn(katakana: string): string {
  if (!isKatakana(katakana)) throw new Error(`hepburn: not katakana: ${katakana}`);
  const morae = toMorae(katakana);
  let out = '';
  // A vowel only lengthens a mora that was itself written out (ショウウン → shoun).
  let dropped = false;
  for (let i = 0; i < morae.length; i++) {
    const mora = morae[i];
    if (mora === undefined) continue;
    const prev = morae[i - 1];
    const next = morae[i + 1];
    switch (mora.kana) {
      case 'ー':
        break;
      case 'ッ':
        out += geminate(next);
        break;
      case 'ン':
        out += next !== undefined && /^[bmp]/.test(next.romaji) ? 'm' : 'n';
        break;
      default:
        dropped = !dropped && isLongVowel(mora, prev, next);
        if (!dropped) out += mora.romaji;
        continue;
    }
    dropped = false;
  }
  return out;
}

function toMorae(katakana: string): Mora[] {
  const morae: Mora[] = [];
  for (const ch of katakana) {
    const last = morae.at(-1);
    if (last !== undefined && (SMALL_Y.has(ch) || SMALL_VOWEL.has(ch)) && combines(last)) {
      last.kana += ch;
      last.romaji = combine(last.romaji, BASE[ch] ?? '', SMALL_Y.has(ch));
      continue;
    }
    morae.push({ kana: ch, romaji: BASE[ch] ?? '' });
  }
  return morae;
}

/** A full-size consonant mora that a following small kana attaches to. */
function combines(mora: Mora): boolean {
  return mora.kana.length === 1 && !'アイエオッンー'.includes(mora.kana) && mora.romaji !== '';
}

function combine(base: string, small: string, isY: boolean): string {
  if (base === 'u') return `w${small}`;
  const stem = base.replace(/[aiueo]$/, '');
  if (!isY) return stem + small;
  const vowel = small.slice(1);
  return PALATAL.has(stem) ? stem + vowel : `${stem}y${vowel}`;
}

function geminate(next: Mora | undefined): string {
  if (next === undefined || /^[aiueo]/.test(next.romaji)) return '';
  return next.romaji.startsWith('ch') ? 't' : next.romaji.charAt(0);
}

/** ウ after an o- or u-sound and オ after an o-sound lengthen the vowel, so they are dropped. */
function isLongVowel(mora: Mora, prev: Mora | undefined, next: Mora | undefined): boolean {
  if (prev === undefined) return false;
  if (mora.kana === 'オ') return prev.romaji.endsWith('o');
  if (mora.kana !== 'ウ') return false;
  if (next !== undefined && (next.kana === 'エ' || next.kana === 'オ')) return false;
  // ツウ is kept: it is almost always two word parts (松浦 matsuura).
  return prev.romaji.endsWith('o') || (prev.romaji.endsWith('u') && prev.kana !== 'ツ');
}
