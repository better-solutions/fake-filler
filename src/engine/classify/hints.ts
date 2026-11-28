import type { FormatHints } from '../../shared/field-type';

const DATE_PATTERN = /\b(yyyy|mm|dd)([/.-])(yyyy|mm|dd)\2(yyyy|mm|dd)\b/;
const LANDLINE = /自宅|固定|\b(?:home|landline)\b/;
const MOBILE = /携帯|\b(?:mobile|cell)\b/;
/** The label word for a reading, written in hiragana (ふりがな, せい) or katakana (フリガナ, セイ). */
const HIRAGANA_WORD = /ふりがな|よみがな|(?<![ぁ-ゖ])(?:せい|めい)(?![ぁ-ゖ])/;
const KATAKANA_WORD = /フリガナ|ヨミガナ|(?<![ァ-ヺー])(?:セイ|メイ)(?![ァ-ヺー])/;
const NO_HYPHEN = /ハイフン(?:なし|無し|不要|を?除く)|\b(?:no|without) (?:hyphens?|dashes?)\b/;

/**
 * Read rendering cues from a field's label texts and placeholder. These are
 * recorded only; the format step decides whether to honour them.
 */
export function formatHintsOf(texts: readonly string[]): FormatHints {
  const text = texts.join(' ').normalize('NFKC').toLowerCase();
  const hints: FormatHints = {};
  // 全角カナ, 半角カナ and カタカナ all contain カナ.
  if (text.includes('カナ')) hints.script = 'katakana';
  else if (text.includes('ひらがな')) hints.script = 'hiragana';
  if (HIRAGANA_WORD.test(text)) hints.labelScript = 'hiragana';
  else if (KATAKANA_WORD.test(text)) hints.labelScript = 'katakana';
  if (text.includes('全角')) hints.width = 'full';
  else if (text.includes('半角')) hints.width = 'half';
  if (NO_HYPHEN.test(text)) hints.noHyphen = true;
  if (MOBILE.test(text)) hints.phoneLine = 'mobile';
  else if (LANDLINE.test(text)) hints.phoneLine = 'landline';
  const date = DATE_PATTERN.exec(text);
  if (date !== null) hints.datePattern = date[0];
  return hints;
}
