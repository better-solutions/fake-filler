import type { Classification, DecidedBy, FieldPart, FieldType } from '../../shared/field-type';
import { matchLabel, matchName, type DictionaryMatch } from './dictionary';
import { formatHintsOf } from './hints';

/** Everything the classifier reads about one field, already pulled out of the DOM. */
export interface Signals {
  /** Raw `autocomplete` attribute. */
  autocomplete: string;
  /** `<input>` type; undefined for other controls. */
  inputType: string | undefined;
  /** Label texts in source order: `<label>`, aria-label, aria-labelledby, nearby text, table cell. */
  labels: readonly string[];
  /** `name`, then `id`. */
  names: readonly string[];
  placeholder: string;
}

export const NO_SIGNALS: Signals = {
  autocomplete: '',
  inputType: undefined,
  labels: [],
  names: [],
  placeholder: '',
};

/** WHATWG autofill field names → field type (and part). */
const AUTOCOMPLETE: Readonly<Record<string, DictionaryMatch>> = {
  name: { fieldType: 'fullName' },
  'given-name': { fieldType: 'givenName' },
  'family-name': { fieldType: 'familyName' },
  username: { fieldType: 'username' },
  nickname: { fieldType: 'username' },
  email: { fieldType: 'email' },
  'new-password': { fieldType: 'password' },
  'current-password': { fieldType: 'password' },
  organization: { fieldType: 'company' },
  'organization-title': { fieldType: 'jobTitle' },
  'street-address': { fieldType: 'street' },
  'address-line1': { fieldType: 'street' },
  'address-line2': { fieldType: 'building' },
  'address-line3': { fieldType: 'building' },
  'address-level1': { fieldType: 'state' },
  'address-level2': { fieldType: 'city' },
  country: { fieldType: 'country' },
  'country-name': { fieldType: 'country' },
  'postal-code': { fieldType: 'zip' },
  bday: { fieldType: 'birthdate' },
  'bday-year': { fieldType: 'birthdate', part: 'year' },
  'bday-month': { fieldType: 'birthdate', part: 'month' },
  'bday-day': { fieldType: 'birthdate', part: 'day' },
  sex: { fieldType: 'gender' },
  tel: { fieldType: 'phone' },
  'tel-national': { fieldType: 'phone' },
  url: { fieldType: 'url' },
};

/** Input types that on their own say what a field is. */
const INPUT_TYPES: Readonly<Record<string, FieldType>> = {
  email: 'email',
  tel: 'phone',
  password: 'password',
  url: 'url',
};

/**
 * Decide a field's type: the first signal that yields one wins, strongest
 * first — `autocomplete` > input `type` > label > name/id > placeholder. No
 * weighting: a weaker signal is never consulted once a stronger one matched.
 */
export function classifySignals(signals: Signals): Classification {
  const formatHints = formatHintsOf([...signals.labels, signals.placeholder]);
  const decided = decide(signals);
  if (decided === undefined) return { fieldType: 'generic', decidedBy: 'generic', formatHints };
  const [match, decidedBy] = decided;
  return withPart({ fieldType: match.fieldType, decidedBy, formatHints }, match.part);
}

function decide(signals: Signals): [DictionaryMatch, DecidedBy] | undefined {
  const byAutocomplete = matchAutocomplete(signals.autocomplete);
  if (byAutocomplete) return [byAutocomplete, 'autocomplete'];
  const byType = signals.inputType === undefined ? undefined : INPUT_TYPES[signals.inputType];
  if (byType) return [{ fieldType: byType }, 'type'];
  const byLabel = firstOf(signals.labels, matchLabel);
  if (byLabel) return [byLabel, 'label'];
  const byName = firstOf(signals.names, matchName);
  if (byName) return [byName, 'name'];
  const byPlaceholder = matchLabel(signals.placeholder);
  if (byPlaceholder) return [byPlaceholder, 'placeholder'];
  return undefined;
}

/** The autofill field name among the tokens (section-, shipping/billing, home/work… are skipped). */
function matchAutocomplete(raw: string): DictionaryMatch | undefined {
  for (const token of raw.toLowerCase().split(/\s+/)) {
    const match = AUTOCOMPLETE[token];
    if (match) return match;
  }
  return undefined;
}

function firstOf(
  texts: readonly string[],
  match: (text: string) => DictionaryMatch | undefined,
): DictionaryMatch | undefined {
  for (const text of texts) {
    const hit = match(text);
    if (hit) return hit;
  }
  return undefined;
}

function withPart(c: Classification, part: FieldPart | undefined): Classification {
  return part === undefined ? c : { ...c, part };
}
