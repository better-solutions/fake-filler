import type { FieldPart, FieldType } from '../../shared/field-type';

/**
 * The built-in EN dictionary. Entries are ordered most specific first, and
 * the first entry that matches wins (no scoring): "Confirm email" is an
 * `emailConfirm` before it is an `email`, "Company name" a `company` before
 * it is a `fullName`.
 *
 * - `phrases` match anywhere in the normalised text, on word boundaries.
 * - `tokens` are short words that are too ambiguous for that: they match only
 *   a whole label, or a whole segment of a name/id.
 */
interface Entry {
  fieldType: FieldType;
  part?: FieldPart;
  phrases: readonly RegExp[];
  tokens?: readonly string[];
}

const CONFIRM = String.raw`(?:confirm|confirmation|re-?enter|re-?type|repeat|verify|verification|again)`;

const ENTRIES: readonly Entry[] = [
  {
    fieldType: 'emailConfirm',
    phrases: [
      new RegExp(String.raw`\b${CONFIRM}\b.*\be-?mail\b`),
      new RegExp(String.raw`\be-?mail\b.*\b${CONFIRM}\b`),
    ],
  },
  {
    fieldType: 'passwordConfirm',
    phrases: [
      new RegExp(String.raw`\b${CONFIRM}\b.*\b(?:password|passwd|pwd)\b`),
      new RegExp(String.raw`\b(?:password|passwd|pwd)\b.*\b${CONFIRM}\b`),
    ],
  },
  {
    fieldType: 'password',
    phrases: [/\b(?:password|passwd|passcode|passphrase|pwd)\b/],
    tokens: ['pw', 'pass'],
  },
  {
    fieldType: 'username',
    phrases: [/\buser ?name\b/, /\buser ?id\b/, /\blogin(?: id| name)?\b/, /\bscreen name\b/],
  },
  {
    fieldType: 'email',
    phrases: [/\be-?mail\b/, /\S@\S/],
    tokens: ['mail'],
  },
  {
    fieldType: 'company',
    phrases: [/\bcompany\b/, /\borgani[sz]ation\b/, /\bemployer\b/, /\bbusiness name\b/],
    tokens: ['org'],
  },
  {
    fieldType: 'jobTitle',
    phrases: [/\bjob title\b/, /\bposition\b/, /\boccupation\b/, /\bdesignation\b/],
    tokens: ['job'],
  },
  {
    fieldType: 'department',
    phrases: [/\bdepartment\b/, /\bdivision\b/],
    tokens: ['dept'],
  },
  {
    fieldType: 'givenName',
    phrases: [/\bfirst ?name\b/, /\bgiven ?name\b/, /\bforename\b/],
    tokens: ['fname'],
  },
  {
    fieldType: 'familyName',
    phrases: [/\blast ?name\b/, /\bfamily ?name\b/, /\bsurname\b/],
    tokens: ['lname'],
  },
  {
    fieldType: 'zip',
    phrases: [/\bzip(?: ?code)?\b/, /\bpost(?:al)? ?code\b/],
    tokens: ['postal'],
  },
  {
    fieldType: 'state',
    phrases: [/\bstate\b/, /\bprovince\b/, /\bregion\b/],
  },
  {
    fieldType: 'city',
    phrases: [/\bcity\b/, /\btown\b/, /\blocality\b/, /\bsuburb\b/],
  },
  {
    fieldType: 'country',
    phrases: [/\bcountry\b/, /\bnation\b/],
  },
  {
    fieldType: 'building',
    phrases: [/\baddr(?:ess)?(?: line)? ?2\b/, /\bapartment\b/, /\bsuite\b/, /\bbuilding\b/],
    tokens: ['apt', 'unit'],
  },
  {
    fieldType: 'street',
    phrases: [/\baddr(?:ess)?(?: line)? ?1\b/, /\bstreet\b/, /\baddress\b/],
    tokens: ['addr'],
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
    phrases: [/\bbirth ?date\b/, /\bbirthday\b/, /\bdate of birth\b/],
    tokens: ['dob', 'bday'],
  },
  {
    fieldType: 'age',
    phrases: [/\byour age\b/],
    tokens: ['age'],
  },
  {
    fieldType: 'gender',
    phrases: [/\bgender\b/],
    tokens: ['sex'],
  },
  {
    fieldType: 'phone',
    phrases: [/\b(?:tele)?phone\b/, /\bmobile\b/, /\bcell ?phone\b/],
    tokens: ['tel', 'cell'],
  },
  {
    fieldType: 'url',
    phrases: [/\bweb ?site\b/, /\bhome ?page\b/],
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
    ],
    tokens: ['bio'],
  },
  {
    fieldType: 'fullName',
    phrases: [/\bfull ?name\b/, /\byour name\b/],
    tokens: ['name'],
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
