import * as v from 'valibot';
import {
  FieldPartSchema,
  FieldTypeSchema,
  KanaScriptSchema,
  describePart,
  type FieldType,
  type FormatHints,
} from './field-type';
import { createRng } from './prng';
import { siteItemsFor, SitesSchema } from './sites';
import type { PersonRecord } from './record';

/**
 * Field rules: user-defined overrides at the top of signal priority. A rule
 * matches fields by selector / label / name (every condition set must hold)
 * and forces a field type, fills a value template, or skips the field.
 */

/** A text condition: plain text means "contains" after normalisation; `/…/` is a case-insensitive regex. */
const TextConditionSchema = v.pipe(v.string(), v.nonEmpty());

export const RuleMatchSchema = v.object({
  selector: v.optional(TextConditionSchema),
  label: v.optional(TextConditionSchema),
  name: v.optional(TextConditionSchema),
});
export type RuleMatch = v.InferOutput<typeof RuleMatchSchema>;

/** Format options a `type` rule may set; they take the explicit-label-hint slot. */
export const RuleFormatSchema = v.object({
  script: v.optional(KanaScriptSchema),
  width: v.optional(v.picklist(['full', 'half'])),
  hyphens: v.optional(v.boolean()),
  date: v.optional(v.pipe(v.string(), v.nonEmpty())),
});
export type RuleFormat = v.InferOutput<typeof RuleFormatSchema>;
export type FormatOption = keyof RuleFormat;

export const RuleActionSchema = v.variant('kind', [
  v.object({
    kind: v.literal('type'),
    fieldType: FieldTypeSchema,
    part: v.optional(FieldPartSchema),
    format: v.optional(RuleFormatSchema),
  }),
  v.object({ kind: v.literal('value'), template: v.string() }),
  v.object({ kind: v.literal('skip') }),
]);
export type RuleAction = v.InferOutput<typeof RuleActionSchema>;

export const FieldRuleSchema = v.object({
  /** Stable id (a UUID for rules made here); kept in copied JSON. */
  id: v.pipe(v.string(), v.nonEmpty()),
  /** Blank means "generated from the matcher and action". */
  name: v.string(),
  enabled: v.boolean(),
  /** Host patterns the rule is scoped to; unset or empty means global. */
  sites: SitesSchema,
  match: RuleMatchSchema,
  action: RuleActionSchema,
});
export type FieldRule = v.InferOutput<typeof FieldRuleSchema>;

/** Which layer a rule, override or setting comes from: the user's own or the team config. */
export const LayerSchema = v.picklist(['mine', 'team']);
export type Layer = v.InferOutput<typeof LayerSchema>;

/** The rule a field was decided by, as the fill report names it. */
export const RuleRefSchema = v.object({
  id: v.string(),
  name: v.string(),
  layer: v.optional(LayerSchema),
});
export type RuleRef = v.InferOutput<typeof RuleRefSchema>;

// ---------------------------------------------------------------- text matching

/** NFKC, lowercase, collapsed whitespace: the same on both sides of a "contains". */
export function normalizeText(text: string): string {
  return text.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
}

const REGEX_FORM = /^\/(.*)\/$/s;

/** The condition's regex, `undefined` for plain text; throws on an invalid regex. */
function regexOf(condition: string): RegExp | undefined {
  const body = REGEX_FORM.exec(condition)?.[1];
  return body === undefined ? undefined : new RegExp(body, 'iu');
}

/** Compile a text condition once into a test. Throws on an invalid regex. */
export function textMatcher(condition: string): (text: string) => boolean {
  const re = regexOf(condition);
  if (re !== undefined) return (text) => re.test(text);
  const needle = normalizeText(condition);
  return (text) => normalizeText(text).includes(needle);
}

export function matchesText(condition: string, text: string): boolean {
  return textMatcher(condition)(text);
}

// ---------------------------------------------------------------- templates

export const PLACEHOLDERS = [
  '{seed}',
  '{digits:N}',
  '{date}',
  '{given}',
  '{family}',
  '{givenKanji}',
  '{familyKanji}',
  '{givenKana}',
  '{familyKana}',
] as const;

const PLACEHOLDER = /\{([^{}]*)\}/g;
const DIGITS = /^digits:(\d{1,2})$/;
const MAX_DIGITS = 20;

type Simple =
  'seed' | 'date' | 'given' | 'family' | 'givenKanji' | 'familyKanji' | 'givenKana' | 'familyKana';
const SIMPLE = new Set<string>([
  'seed',
  'date',
  'given',
  'family',
  'givenKanji',
  'familyKanji',
  'givenKana',
  'familyKana',
] satisfies Simple[]);

function isSimple(name: string): name is Simple {
  return SIMPLE.has(name);
}

/** Placeholders in the template that are not in the closed set. */
export function unknownPlaceholders(template: string): string[] {
  return Array.from(template.matchAll(PLACEHOLDER), (m) => m[1] ?? '').filter((name) => {
    if (isSimple(name)) return false;
    const digits = DIGITS.exec(name)?.[1];
    return digits === undefined || Number(digits) < 1 || Number(digits) > MAX_DIGITS;
  });
}

function yyyymmdd(date: Date): string {
  const pad = (n: number, width: number): string => String(n).padStart(width, '0');
  return `${pad(date.getFullYear(), 4)}${pad(date.getMonth() + 1, 2)}${pad(date.getDate(), 2)}`;
}

function simpleValue(name: Simple, record: PersonRecord, today: Date): string {
  const ja = record.locale === 'ja' ? record.name : undefined;
  switch (name) {
    case 'seed':
      return record.seed.toString(36);
    case 'date':
      return yyyymmdd(today);
    case 'given':
      return (ja?.romaji.given ?? record.name.given).toLowerCase();
    case 'family':
      return (ja?.romaji.family ?? record.name.family).toLowerCase();
    case 'givenKanji':
      return ja?.given ?? '';
    case 'familyKanji':
      return ja?.family ?? '';
    case 'givenKana':
      return ja?.kana.given ?? '';
    case 'familyKana':
      return ja?.kana.family ?? '';
  }
}

/**
 * Render a value template from the record. `{digits:N}` draws from a PRNG
 * seeded by the record, so the same record renders the same value. Unknown
 * placeholders (rejected at save time) are left as written.
 */
export function renderTemplate(template: string, record: PersonRecord, today: Date): string {
  const rng = createRng(record.seed ^ 0x5eed);
  return template.replace(PLACEHOLDER, (whole, name: string) => {
    if (isSimple(name)) return simpleValue(name, record, today);
    const digits = DIGITS.exec(name)?.[1];
    if (digits === undefined) return whole;
    return Array.from({ length: Number(digits) }, () => String(rng.int(0, 9))).join('');
  });
}

// ---------------------------------------------------------------- checkbox values

const CHECKBOX_WORDS: Readonly<Record<string, boolean>> = {
  on: true,
  true: true,
  '1': true,
  off: false,
  false: false,
  '0': false,
};

/** A checkbox value's checked state; `undefined` for anything but on/off/true/false/1/0. */
export function checkboxState(value: string): boolean | undefined {
  return CHECKBOX_WORDS[value.trim().toLowerCase()];
}

/** Whether a selector names only checkboxes, so a value rule must be a checkbox word. */
function targetsCheckbox(selector: string | undefined): boolean {
  return selector !== undefined && /\[\s*type\s*=\s*["']?checkbox["']?\s*\]/i.test(selector);
}

// ---------------------------------------------------------------- format options

const KANA_TYPES = new Set<FieldType>([
  'kanaFull',
  'kanaFamily',
  'kanaGiven',
  'addressKana',
  'companyKana',
]);
const DIGIT_TYPES = new Set<FieldType>(['phone', 'zip']);
const WIDTH_TYPES = new Set<FieldType>([
  'fullName',
  'familyName',
  'givenName',
  'city',
  'street',
  'building',
  'company',
  'department',
  'jobTitle',
]);

/** The format options that change how a field of this type renders. */
export function applicableFormats(fieldType: FieldType): FormatOption[] {
  if (KANA_TYPES.has(fieldType)) return ['script', 'width'];
  if (DIGIT_TYPES.has(fieldType)) return ['width', 'hyphens'];
  if (WIDTH_TYPES.has(fieldType)) return ['width'];
  if (fieldType === 'birthdate') return ['date'];
  return [];
}

/** A rule's format as the format step's explicit hints. */
export function formatHintsOfRule(format: RuleFormat): FormatHints {
  const hints: FormatHints = {};
  if (format.script !== undefined) hints.script = format.script;
  if (format.width !== undefined) hints.width = format.width;
  if (format.hyphens === false) hints.noHyphen = true;
  if (format.date !== undefined) hints.datePattern = format.date;
  return hints;
}

// ---------------------------------------------------------------- validation

export interface RuleIssue {
  /** Where in the rule: `match`, `match.label`, `action.template`, … */
  path: string;
  message: string;
}

/** Whether a selector parses, in a DOM; every selector passes where there is none. */
export const domSelectorValid = (selector: string): boolean => {
  if (typeof document === 'undefined') return true;
  try {
    document.createDocumentFragment().querySelector(selector);
    return true;
  } catch {
    return false;
  }
};

/** Save-time validation, beyond the schema: every problem with its path. */
export function validateRule(
  rule: FieldRule,
  selectorValid: (selector: string) => boolean = domSelectorValid,
): RuleIssue[] {
  const issues: RuleIssue[] = [];
  const { selector, label, name } = rule.match;
  if (selector === undefined && label === undefined && name === undefined) {
    issues.push({ path: 'match', message: 'Add at least one condition: selector, label or name' });
  }
  if (selector !== undefined && !selectorValid(selector)) {
    issues.push({ path: 'match.selector', message: 'Invalid CSS selector' });
  }
  for (const key of ['label', 'name'] as const) {
    const condition = rule.match[key];
    if (condition === undefined) continue;
    try {
      regexOf(condition);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      issues.push({ path: `match.${key}`, message: `Invalid regex: ${detail}` });
    }
  }
  const { action } = rule;
  if (action.kind === 'value') {
    for (const unknown of unknownPlaceholders(action.template)) {
      issues.push({ path: 'action.template', message: `Unknown placeholder {${unknown}}` });
    }
    if (targetsCheckbox(selector) && checkboxState(action.template) === undefined) {
      issues.push({
        path: 'action.template',
        message: 'A checkbox takes on, off, true, false, 1 or 0',
      });
    }
  }
  if (action.kind === 'type' && action.format !== undefined) {
    const allowed = applicableFormats(action.fieldType);
    for (const [key, value] of Object.entries(action.format)) {
      if (value !== undefined && !allowed.some((option) => option === key)) {
        issues.push({
          path: `action.format.${key}`,
          message: `${action.fieldType} takes no ${key} option`,
        });
      }
    }
  }
  return issues;
}

// ---------------------------------------------------------------- names

function describeMatch({ selector, label, name }: RuleMatch): string {
  const parts: string[] = [];
  if (selector !== undefined) parts.push(`selector ${JSON.stringify(selector)}`);
  if (label !== undefined) parts.push(`label ${JSON.stringify(label)}`);
  if (name !== undefined) parts.push(`name ${JSON.stringify(name)}`);
  return parts.length === 0 ? 'no condition' : parts.join(', ');
}

export function describeAction(action: RuleAction): string {
  switch (action.kind) {
    case 'type':
      return action.part === undefined
        ? action.fieldType
        : `${action.fieldType} ${describePart(action.part)}`;
    case 'value':
      return `value ${action.template}`;
    case 'skip':
      return 'skip';
  }
}

/** The name a rule without one gets: matcher → action. */
export function generatedName(rule: Pick<FieldRule, 'match' | 'action'>): string {
  return `${describeMatch(rule.match)} → ${describeAction(rule.action)}`;
}

export function displayName(rule: FieldRule): string {
  return rule.name.trim() === '' ? generatedName(rule) : rule.name.trim();
}

// ---------------------------------------------------------------- list operations

/** Add, or replace the item (rule or override) with the same id. */
export function upsertById<T extends { id: string }>(items: readonly T[], item: T): T[] {
  return items.some((i) => i.id === item.id)
    ? items.map((i) => (i.id === item.id ? item : i))
    : [...items, item];
}

export function ruleToJson(rule: FieldRule): string {
  return JSON.stringify(rule, null, 2);
}

export type ParsedRule = { ok: true; rule: FieldRule } | { ok: false; error: string };

export function parseRuleJson(json: string): ParsedRule {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, error: 'Not valid JSON' };
  }
  const result = v.safeParse(FieldRuleSchema, raw);
  if (result.success) return { ok: true, rule: result.output };
  const [issue] = result.issues;
  const path = v.getDotPath(issue) ?? '';
  return {
    ok: false,
    error: `Not a field rule${path === '' ? '' : ` (${path})`}: ${issue.message}`,
  };
}

/** Append a pasted rule; one whose id is already taken gets a new id. */
export function pasteRule(
  rules: readonly FieldRule[],
  rule: FieldRule,
  newId: () => string = () => crypto.randomUUID(),
): FieldRule[] {
  const id = rules.some((r) => r.id === rule.id) ? newId() : rule.id;
  return [...rules, { ...rule, id }];
}

/** Enabled site rules for the origin that decided none of the fields, for the report. */
export function unmatchedSiteRules(
  rules: readonly FieldRule[],
  origin: string | undefined,
  fields: readonly { rule?: RuleRef | undefined }[],
): RuleRef[] {
  const decided = new Set(fields.flatMap((field) => (field.rule ? [field.rule.id] : [])));
  return siteItemsFor(rules, origin)
    .filter((rule) => rule.enabled && !decided.has(rule.id))
    .map((rule) => ({ id: rule.id, name: displayName(rule) }));
}
