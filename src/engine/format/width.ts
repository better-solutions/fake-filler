import { FULL_WIDTH_SPACE } from '../../shared/kana';

/**
 * Width conversions for the format step: full-width katakana → half-width
 * (ｻﾄｳ), and ASCII ↔ full-width forms (090 ↔ ０９０).
 */

const COMBINING_DAKUTEN = '゙';
const COMBINING_HANDAKUTEN = '゚';

/** Full-width katakana → its half-width form, built from NFKC (which maps the other way). */
const HALF_KATAKANA: ReadonlyMap<string, string> = (() => {
  const map = new Map<string, string>([
    // No half-width form: the nearest full-size kana.
    ['ヮ', 'ﾜ'],
    ['ヵ', 'ｶ'],
    ['ヶ', 'ｹ'],
    ['ヰ', 'ｲ'],
    ['ヱ', 'ｴ'],
    [COMBINING_DAKUTEN, 'ﾞ'],
    [COMBINING_HANDAKUTEN, 'ﾟ'],
    [FULL_WIDTH_SPACE, ' '],
  ]);
  // U+FF66 ｦ … U+FF9D ﾝ: the half-width katakana block.
  for (let code = 0xff66; code <= 0xff9d; code++) {
    const half = String.fromCharCode(code);
    map.set(half.normalize('NFKC'), half);
  }
  return map;
})();

/** Full-width katakana → half-width; ガ becomes ｶﾞ. Other characters pass through. */
export function toHalfWidthKatakana(text: string): string {
  // NFD splits ガ into カ + U+3099, so each piece maps on its own; only
  // katakana is split, so が stays が.
  return text.replace(/[ァ-ヺー\u3000]/g, (kana) =>
    Array.from(kana.normalize('NFD'), (ch) => HALF_KATAKANA.get(ch) ?? ch).join(''),
  );
}

const FULL_WIDTH_OFFSET = 0xfee0;

/** ASCII → full-width forms (`-` → `－`, space → U+3000). */
export function toFullWidthAscii(text: string): string {
  return text.replace(/[!-~ ]/g, (ch) =>
    ch === ' ' ? FULL_WIDTH_SPACE : String.fromCharCode(ch.charCodeAt(0) + FULL_WIDTH_OFFSET),
  );
}

/** Full-width ASCII forms → ASCII (U+3000 → space). */
export function toHalfWidthAscii(text: string): string {
  return text.replace(/[！-～\u3000]/g, (ch) =>
    ch === FULL_WIDTH_SPACE ? ' ' : String.fromCharCode(ch.charCodeAt(0) - FULL_WIDTH_OFFSET),
  );
}
