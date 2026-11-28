import type { FieldPart, FieldType } from '../../shared/field-type';

/**
 * The built-in dictionary: one merged JA + EN list, applied whatever the
 * fill's locale. Entries are ordered most specific first, and the first
 * entry that matches wins (no scoring): "Confirm email" / メール(確認) is an
 * `emailConfirm` before it is an `email`; 会社名フリガナ is a `companyKana`
 * before 会社名 is a `company`, before 名 is a `givenName`.
 *
 * - `phrases` match anywhere in the normalised text (EN ones on word
 *   boundaries; JA has no word boundaries, so JA ones are anchored or
 *   guarded by look-arounds where a shorter word hides in a longer one).
 * - `tokens` are short words that are too ambiguous for that: they match only
 *   a whole label, or a whole segment of a name/id (姓/名/セイ/メイ/sei/mei).
 */
interface Entry {
  fieldType: FieldType;
  part?: FieldPart;
  phrases: readonly RegExp[];
  tokens?: readonly string[];
}

const CONFIRM = String.raw`(?:confirm|confirmation|re-?enter|re-?type|repeat|verify|verification|again)`;
const JA_CONFIRM = '(?:確認|再入力|再度|もう一度)';
/** Words that ask for a reading. */
const KANA = '(?:フリガナ|ふりがな|カナ|かな|よみがな)';
const EN_KANA = String.raw`\b(?:kana|furigana)\b`;

const ENTRIES: readonly Entry[] = [
  {
    fieldType: 'emailConfirm',
    phrases: [
      new RegExp(String.raw`\b${CONFIRM}\b.*\be-?mail\b`),
      new RegExp(String.raw`\be-?mail\b.*\b${CONFIRM}\b`),
      new RegExp(`(?:メール|e-?mail).*${JA_CONFIRM}`),
      new RegExp(`${JA_CONFIRM}用?.*(?:メール|e-?mail)`),
    ],
  },
  {
    fieldType: 'passwordConfirm',
    phrases: [
      new RegExp(String.raw`\b${CONFIRM}\b.*\b(?:password|passwd|pwd)\b`),
      new RegExp(String.raw`\b(?:password|passwd|pwd)\b.*\b${CONFIRM}\b`),
      new RegExp(`パスワード.*${JA_CONFIRM}`),
      new RegExp(`${JA_CONFIRM}用?.*パスワード`),
    ],
  },
  {
    fieldType: 'password',
    phrases: [/\b(?:password|passwd|passcode|passphrase|pwd)\b/, /パスワード|暗証番号/],
    tokens: ['pw', 'pass'],
  },
  {
    fieldType: 'username',
    phrases: [
      /\buser ?name\b/,
      /\buser ?id\b/,
      /\blogin(?: id| name)?\b/,
      /\bscreen name\b/,
      /ユーザー?名|ユーザー?id|ログインid|アカウント名|ニックネーム|ハンドルネーム/,
    ],
  },
  // Readings come before the names, companies and addresses they read.
  {
    fieldType: 'companyKana',
    phrases: [
      new RegExp(String.raw`\b(?:company|organi[sz]ation|business)\b.*${EN_KANA}`),
      new RegExp(`(?:会社|法人|企業|団体|勤務先).*${KANA}`),
    ],
  },
  {
    fieldType: 'addressKana',
    phrases: [
      new RegExp(String.raw`\b(?:address|street|city)\b.*${EN_KANA}`),
      new RegExp(`(?:住所|所在地|市区町村|町名|町域|番地).*${KANA}`),
    ],
  },
  {
    fieldType: 'kanaFamily',
    phrases: [
      new RegExp(String.raw`\b(?:last|family|sur) ?name\b.*${EN_KANA}`),
      new RegExp(String.raw`${EN_KANA}.*\b(?:last|family|sur) ?name\b`),
      /\bsei ?kana\b|\bkana ?sei\b/,
      new RegExp(`(?:姓(?!名)|苗字|名字).*${KANA}`),
      new RegExp(`${KANA} (?:姓|セイ|せい)$`),
      // セイ/メイ lead a label that adds a script hint: セイ（全角カナ）.
      /^(?:セイ|せい)(?: |$)/,
    ],
  },
  {
    fieldType: 'kanaGiven',
    phrases: [
      new RegExp(String.raw`\b(?:first|given) ?name\b.*${EN_KANA}`),
      new RegExp(String.raw`${EN_KANA}.*\b(?:first|given) ?name\b`),
      /\bmei ?kana\b|\bkana ?mei\b/,
      new RegExp(`(?<![氏姓])名(?!前).*${KANA}`),
      new RegExp(`${KANA} (?:名|メイ|めい)$`),
      /^(?:メイ|めい)(?: |$)/,
    ],
  },
  {
    fieldType: 'kanaFull',
    phrases: [
      /\bfurigana\b/,
      /\bname ?kana\b|\bkana ?name\b/,
      new RegExp(`(?:氏名|姓名|お?名前|フルネーム).*${KANA}`),
      new RegExp(`${KANA}.*(?:氏名|姓名|お?名前)`),
    ],
    tokens: ['kana', 'フリガナ', 'ふりがな', 'カナ', 'よみがな'],
  },
  {
    fieldType: 'romajiName',
    phrases: [/\bromaji\b/, /ローマ字|(?:氏名|名前|姓名).*英字|英字.*(?:氏名|名前|表記)/],
  },
  {
    fieldType: 'email',
    phrases: [/\be-?mail\b/, /\S@\S/, /メール/],
    tokens: ['mail'],
  },
  {
    fieldType: 'company',
    phrases: [
      /\bcompany\b/,
      /\borgani[sz]ation\b/,
      /\bemployer\b/,
      /\bbusiness name\b/,
      /(?:会社|法人|企業|団体)名|勤務先/,
    ],
    tokens: ['org', '会社'],
  },
  {
    fieldType: 'jobTitle',
    phrases: [/\bjob title\b/, /\bposition\b/, /\boccupation\b/, /\bdesignation\b/, /役職|肩書/],
    tokens: ['job'],
  },
  {
    fieldType: 'department',
    phrases: [/\bdepartment\b/, /\bdivision\b/, /部署|所属/],
    tokens: ['dept'],
  },
  {
    fieldType: 'givenName',
    phrases: [/\bfirst ?name\b/, /\bgiven ?name\b/, /\bforename\b/, /下の名前|^名(?: |$)/],
    tokens: ['fname', 'mei'],
  },
  {
    fieldType: 'familyName',
    phrases: [/\blast ?name\b/, /\bfamily ?name\b/, /\bsurname\b/, /苗字|名字|^姓(?: |$)/],
    tokens: ['lname', 'sei', 'myoji'],
  },
  {
    fieldType: 'zip',
    phrases: [/\bzip(?: ?code)?\b/, /\bpost(?:al)? ?code\b/, /郵便番号|〒/],
    tokens: ['postal', 'yubin'],
  },
  {
    fieldType: 'prefecture',
    phrases: [/\bprefecture\b/, /都道府県/],
    tokens: ['pref', 'todofuken'],
  },
  {
    fieldType: 'state',
    phrases: [/\bstate\b/, /\bprovince\b/, /\bregion\b/],
  },
  {
    fieldType: 'city',
    phrases: [
      /\bcity\b/,
      /\btown\b/,
      /\blocality\b/,
      /\bsuburb\b/,
      /市区町村|市町村|区市町村|市区郡/,
    ],
  },
  {
    fieldType: 'country',
    phrases: [/\bcountry\b/, /\bnation\b/, /国名|国籍/],
    tokens: ['国'],
  },
  {
    fieldType: 'building',
    phrases: [
      /\baddr(?:ess)?(?: line)? ?2\b/,
      /\bapartment\b/,
      /\bsuite\b/,
      /\bbuilding\b/,
      /建物|マンション|アパート|ビル名|部屋番号|住所 ?2/,
    ],
    tokens: ['apt', 'unit'],
  },
  {
    fieldType: 'street',
    phrases: [
      /\baddr(?:ess)?(?: line)? ?1\b/,
      /\bstreet\b/,
      /\baddress\b/,
      /番地|町名|町域|丁目|住所|所在地/,
    ],
    tokens: ['addr', 'jusho'],
  },
  {
    fieldType: 'birthdate',
    part: 'year',
    phrases: [/\bbirth ?year\b/, /\byear of birth\b/],
  },
  {
    fieldType: 'birthdate',
    part: 'month',
    phrases: [/\bbirth ?month\b/, /\bmonth of birth\b/],
  },
  {
    fieldType: 'birthdate',
    part: 'day',
    phrases: [/\bbirth day\b/, /\bday of birth\b/],
  },
  {
    fieldType: 'birthdate',
    phrases: [/\bbirth ?date\b/, /\bbirthday\b/, /\bdate of birth\b/, /生年月日|誕生日/],
    tokens: ['dob', 'bday'],
  },
  {
    fieldType: 'age',
    phrases: [/\byour age\b/, /年齢/],
    tokens: ['age'],
  },
  {
    fieldType: 'gender',
    phrases: [/\bgender\b/, /性別/],
    tokens: ['sex'],
  },
  {
    fieldType: 'phone',
    phrases: [/\b(?:tele)?phone\b/, /\bmobile\b/, /\bcell ?phone\b/, /電話|携帯番号/],
    tokens: ['tel', 'cell', 'denwa'],
  },
  {
    fieldType: 'url',
    phrases: [/\bweb ?site\b/, /\bhome ?page\b/, /ホームページ|ウェブサイト|webサイト/],
    tokens: ['url', 'web', 'site'],
  },
  {
    fieldType: 'freeText',
    phrases: [
      /\bcomments?\b/,
      /\bmessage\b/,
      /\bnotes?\b/,
      /\babout (?:you|me|yourself)\b/,
      /\bdescription\b/,
      /\b(?:in|en)quiry\b/,
      /備考|お問い?合わ?せ|内容|メッセージ|ご意見|ご要望|ご質問|自己紹介|コメント/,
    ],
    tokens: ['bio'],
  },
  {
    fieldType: 'fullName',
    phrases: [/\bfull ?name\b/, /\byour name\b/, /氏名|姓名|お?名前|フルネーム/],
    tokens: ['name', 'shimei', 'namae'],
  },
];

export interface DictionaryMatch {
  fieldType: FieldType;
  part?: FieldPart;
}

/**
 * Normalise label-like text before matching: NFKC, lowercase, drop
 * required/optional markers, `*`, `※`, colons and brackets.
 */
export function normalizeLabel(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/必須|任意|\brequired\b|\boptional\b/g, ' ')
    .replace(/[*※:()[\]{}<>「」『』【】〔〕]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The words of a name/id: camelCase, separators and letter/digit boundaries split. */
export function idText(raw: string): string[] {
  return raw
    .normalize('NFKC')
    .replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2')
    .replace(/(\p{L})(\p{N})|(\p{N})(\p{L})/gu, '$1$3 $2$4')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/** Match a label, aria name, nearby text or placeholder. */
export function matchLabel(raw: string): DictionaryMatch | undefined {
  const text = normalizeLabel(raw);
  if (text === '') return undefined;
  return firstMatch((entry) => matchesPhrase(entry, text) || entry.tokens?.includes(text) === true);
}

/** Match a `name` or `id` attribute. */
export function matchName(raw: string): DictionaryMatch | undefined {
  const words = idText(raw);
  if (words.length === 0) return undefined;
  const text = words.join(' ');
  return firstMatch(
    (entry) =>
      matchesPhrase(entry, text) || words.some((word) => entry.tokens?.includes(word) === true),
  );
}

function matchesPhrase(entry: Entry, text: string): boolean {
  return entry.phrases.some((phrase) => phrase.test(text));
}

function firstMatch(test: (entry: Entry) => boolean): DictionaryMatch | undefined {
  const entry = ENTRIES.find(test);
  if (entry === undefined) return undefined;
  return entry.part === undefined
    ? { fieldType: entry.fieldType }
    : { fieldType: entry.fieldType, part: entry.part };
}
