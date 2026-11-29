import type {
  Classification,
  DatePart,
  FieldType,
  FormatHints,
  PhoneLine,
  SlicePart,
} from '../shared/field-type';
import { normalizeLabel } from './classify/dictionary';
import { classifySignals, NO_SIGNALS } from './classify/classify';
import { formatHintsOf } from './classify/hints';
import { textBefore, visibleLabelOf } from './classify/signals';
import type { Field } from './detect';
import { isElement, isInput, isSelect, textOf } from './dom';

/**
 * Split groups: consecutive fields that share one label container (a table
 * cell, `<dd>`, fieldset, row…) and together hold one value — zip 3+4, a
 * 3-part phone, 姓/名, Y/M/D. Members after the first have no visible label of
 * their own (a hyphen or a 年/月/日 unit doesn't count). Parts go by DOM order,
 * confirmed by `maxlength` and by the option ranges of Y/M/D selects; a run
 * that doesn't fit its type's shape stays ungrouped.
 */

/** Field types a group can hold, and the member types that name one of their parts. */
const PART_TYPES: Readonly<Partial<Record<FieldType, readonly FieldType[]>>> = {
  zip: [],
  phone: [],
  fullName: ['familyName', 'givenName'],
  kanaFull: ['kanaFamily', 'kanaGiven'],
  romajiName: [],
  birthdate: [],
};

/** Containers that are a whole form, never one field's label container. */
const NOT_A_CONTAINER = 'form, body, html';

/** Text between parts: hyphens, slashes, 〒 and date units. */
const SEPARATOR = /^[\s\-‐‑‒–—―ー−~〜～/／.,、・〒年月日]*$/;

/** Regroup `fields` (in document order): members of a split group get the group's type and a part. */
export function withSplitGroups(fields: readonly Field[]): Field[] {
  const result = [...fields];
  for (let i = 0; i < result.length; i++) {
    const grouped = groupAt(result, i);
    if (grouped === undefined) continue;
    result.splice(i, grouped.length, ...grouped);
    i += grouped.length - 1;
  }
  return result;
}

/** The group led by `fields[i]`, regrouped; `undefined` when it leads none. */
function groupAt(fields: readonly Field[], i: number): Field[] | undefined {
  const lead = fields[i];
  if (lead === undefined || !isPartControl(lead)) return undefined;
  const run = [lead];
  for (const candidate of fields.slice(i + 1)) {
    if (!isPartControl(candidate) || !isSeparator(visibleLabelOf(candidate.el))) break;
    run.push(candidate);
  }
  // The longest run whose container holds just its own fields.
  let container: HTMLElement | undefined;
  while (run.length > 1) {
    container = sharedContainer(run, fields);
    if (container !== undefined) break;
    run.pop();
  }
  if (container === undefined) return undefined;

  const groupLabel = lead.label || textBefore(container);
  const classified = groupClassification(lead.classification, groupLabel);
  if (classified === undefined) return undefined;
  // The container's label speaks for the whole group (自宅 → landline), even when the lead classified itself.
  const group = {
    ...classified,
    formatHints: { ...formatHintsOf([groupLabel]), ...classified.formatHints },
  };
  const compatible = [group.fieldType, 'generic', ...(PART_TYPES[group.fieldType] ?? [])];
  // A container that also holds some other field is not one label container.
  if (run.some((member) => !compatible.includes(member.classification.fieldType))) return undefined;

  const classifications = partsOf(group, run);
  if (classifications === undefined) return undefined;
  return run.map((member, index) => {
    const own = member.classification;
    const classification = classifications[index] ?? own;
    return {
      ...member,
      label: isSeparator(member.label) ? groupLabel : member.label,
      classification: {
        ...classification,
        formatHints: { ...group.formatHints, ...own.formatHints, ...classification.formatHints },
        decidedBy: own.fieldType === 'generic' ? group.decidedBy : own.decidedBy,
      },
    };
  });
}

/** Only text inputs and native selects are parts of a split value. */
function isPartControl(field: Field): boolean {
  // A field a rule decided never joins a group the classifier forms.
  if (field.rule !== undefined) return false;
  return field.target.kind === 'text' || field.target.kind === 'select';
}

function isSeparator(label: string): boolean {
  return SEPARATOR.test(normalizeLabel(label));
}

/**
 * The smallest element holding every member, if it holds no other field and
 * is not the whole form.
 */
function sharedContainer(
  members: readonly Field[],
  fields: readonly Field[],
): HTMLElement | undefined {
  const [first, ...rest] = members;
  if (first === undefined) return undefined;
  let container = first.el.parentElement;
  while (container !== null && !rest.every((member) => container?.contains(member.el))) {
    container = container.parentElement;
  }
  if (container === null || container.matches(NOT_A_CONTAINER)) return undefined;
  const inside = fields.filter((field) => container.contains(field.el));
  return inside.every((field) => members.includes(field)) ? container : undefined;
}

/** What the group holds: the lead's own type if it splits, else what the container's label says. */
function groupClassification(lead: Classification, groupLabel: string): Classification | undefined {
  if (lead.fieldType in PART_TYPES) return lead;
  if (lead.fieldType !== 'generic') return undefined;
  const byLabel = classifySignals({ ...NO_SIGNALS, labels: [groupLabel] });
  return byLabel.fieldType in PART_TYPES ? byLabel : undefined;
}

type PartClassification = Pick<Classification, 'fieldType' | 'part'> & {
  formatHints?: FormatHints;
};

/** Each member's type and part, or `undefined` when the run isn't this type's shape. */
function partsOf(
  group: Classification,
  members: readonly Field[],
): PartClassification[] | undefined {
  const { fieldType } = group;
  const count = members.length;
  const slices = (): PartClassification[] =>
    members.map((_, index) => ({ fieldType, part: { index, of: count } satisfies SlicePart }));
  switch (fieldType) {
    case 'zip':
      return count === 2 && zipFits(members) ? slices() : undefined;
    case 'phone': {
      if (count !== 3 || !phoneFits(members)) return undefined;
      const phoneLine = group.formatHints.phoneLine ?? phoneLineOf(members);
      return slices().map((part) => ({ ...part, formatHints: { phoneLine } }));
    }
    case 'fullName':
    case 'kanaFull':
      return count === 2 ? (nameParts(fieldType, members) ?? slices()) : undefined;
    case 'romajiName':
      return count === 2 ? slices() : undefined;
    case 'birthdate':
      return count === 3 ? dateParts(members) : undefined;
    default:
      return undefined;
  }
}

function maxLengthOf(field: Field): number | undefined {
  const { el } = field;
  return isInput(el) && el.maxLength > 0 ? el.maxLength : undefined;
}

/** Whether each part's `maxlength`, where set, is within `[min, max]` for its position. */
function maxLengthsWithin(
  members: readonly Field[],
  ranges: readonly (readonly [min: number, max: number])[],
): boolean {
  return members.every((member, index) => {
    const length = maxLengthOf(member);
    const [min, max] = ranges[index] ?? [0, 0];
    return length === undefined || (length >= min && length <= max);
  });
}

/** A 〒 zip is 3+4 (a 5/4 ZIP+4 is not one; the record can't fill it part by part). */
function zipFits(members: readonly Field[]): boolean {
  return maxLengthsWithin(members, [
    [3, 3],
    [4, 4],
  ]);
}

/** A phone is 2–5 digits (area code, or 0X0 for a mobile), then up to 4, then 4. */
function phoneFits(members: readonly Field[]): boolean {
  return maxLengthsWithin(members, [
    [2, 5],
    [1, 4],
    [4, 4],
  ]);
}

/** The mobile (3/4/4) when every part's `maxlength` takes it; else the landline (03/…). */
function phoneLineOf(members: readonly Field[]): PhoneLine {
  const mobile = [3, 4, 4];
  const fits = members.every((member, index) => {
    const max = maxLengthOf(member);
    return max === undefined || max >= (mobile[index] ?? 0);
  });
  return fits ? 'mobile' : 'landline';
}

/**
 * A 2-part name whose member says which part it is (placeholder 姓, name
 * `mei`) gets that part, and the other member the rest; `undefined` when
 * neither says, so the parts go by position.
 */
function nameParts(
  fieldType: 'fullName' | 'kanaFull',
  members: readonly Field[],
): PartClassification[] | undefined {
  const [family, given] = PART_TYPES[fieldType] ?? [];
  if (family === undefined || given === undefined) return undefined;
  const own = members.map((member) => member.classification.fieldType);
  const knownIndex = own.findIndex((type) => type === family || type === given);
  if (knownIndex === -1) return undefined;
  const known = own[knownIndex];
  const other = known === family ? given : family;
  return own.map((_, index) => ({ fieldType: index === knownIndex ? (known ?? family) : other }));
}

// ---------------------------------------------------------------- Y/M/D

const DATE_WORDS: readonly (readonly [DatePart, RegExp])[] = [
  ['year', /^(?:年|y{1,4}|year|nen)$/],
  ['month', /^(?:月|m{1,2}|month|tsuki)$/],
  ['day', /^(?:日|d{1,2}|day|hi)$/],
];

/**
 * Y/M/D parts: what each member says (an explicit part, its options' range,
 * the unit written after it, its placeholder or name, a 4-character
 * `maxlength`), then the rest in order — M/D/Y when the year comes last, else
 * Y/M/D. `undefined` unless the three parts come out distinct.
 */
function dateParts(members: readonly Field[]): PartClassification[] | undefined {
  const known = members.map(dateEvidence);
  const yearLast = known[known.length - 1] === 'year';
  const order: DatePart[] = yearLast ? ['month', 'day', 'year'] : ['year', 'month', 'day'];
  const left = order.filter((part) => !known.includes(part));
  const parts = known.map((part) => part ?? left.shift());
  if (new Set(parts).size !== 3 || parts.includes(undefined)) return undefined;
  return parts.map((part) => ({ fieldType: 'birthdate', part }));
}

function dateEvidence({ el, classification }: Field): DatePart | undefined {
  if (typeof classification.part === 'string') return classification.part;
  if (isSelect(el)) {
    const byRange = partByRange(el);
    if (byRange !== undefined) return byRange;
  }
  const words = [
    unitAfter(el),
    el.getAttribute('placeholder') ?? '',
    el.getAttribute('name') ?? '',
  ];
  for (const word of words) {
    const text = word.normalize('NFKC').trim().toLowerCase();
    const hit = DATE_WORDS.find(([, pattern]) => pattern.test(text));
    if (hit !== undefined) return hit[0];
  }
  return isInput(el) && el.maxLength === 4 ? 'year' : undefined;
}

/** Years run past 31, months stop at 12, days at 31. */
function partByRange(select: HTMLSelectElement): DatePart | undefined {
  const numbers = Array.from(select.options).flatMap((option) => {
    const digits = /\d+/.exec(option.value) ?? /\d+/.exec(textOf(option).normalize('NFKC'));
    return digits === null ? [] : [Number(digits[0])];
  });
  if (numbers.length === 0) return undefined;
  const max = Math.max(...numbers);
  if (max > 31) return 'year';
  if (max <= 12) return 'month';
  return 'day';
}

/** The first character of the text right after a control: 年, 月 or 日 in `<input>年`. */
function unitAfter(el: HTMLElement): string {
  for (let node = el.nextSibling; node !== null; node = node.nextSibling) {
    if (isElement(node) && node.matches('input, select, textarea')) return '';
    const text = textOf(node);
    if (text) return text.charAt(0);
  }
  return '';
}
