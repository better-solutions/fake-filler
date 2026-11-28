import type { Classification, FieldType, FormatHints, KanaScript } from '../../shared/field-type';
import { toHiragana } from '../../shared/kana';
import type { FormatOptions } from '../../shared/messages';
import type { PersonRecord } from '../../shared/record';
import { PASSWORD_LENGTH, passwordsFrom, valueFor, type AddressTrim, type Control } from './value';
import { toFullWidthAscii, toHalfWidthAscii, toHalfWidthKatakana } from './width';

/**
 * The format step: render one field's canonical value the way the page
 * expects it (kana script, width, hyphens) and fit it to the field's
 * constraints. Record values are never re-rolled: a value that does not fit
 * gets a shorter rendering, else is truncated or clamped and reported
 * `adjusted`; one that misses the page's `pattern` is reported `invalid`.
 */

/** A field's own constraints, as its attributes spell them. */
export interface Constraints {
  maxLength?: number;
  minLength?: number;
  /** The `pattern` attribute's source; matched against the whole value. */
  pattern?: string;
  min?: string;
  max?: string;
  step?: string;
}

export type { FormatOptions };

/** Everything about the field besides its classification. */
export interface FieldContext {
  control: Control;
  constraints?: Constraints;
  /** Field types in the same form (or page), for sibling-aware address lines. */
  siblings?: ReadonlySet<FieldType>;
  options?: FormatOptions;
}

/** The value to fill, and why it is not exactly the record's value, if it is not. */
export interface Formatted {
  value: string;
  /** Set when the value was shortened, truncated or clamped to fit the field. */
  adjusted?: string;
  /** Set when the value misses the field's `pattern`. */
  invalid?: string;
}

export const PATTERN_MISS = 'value does not match the pattern';

/** At most this many seeded passwords are tried against a `pattern`. */
const PASSWORD_ATTEMPTS = 20;

/** The rendered value for one field; `undefined` when the record holds nothing for it. */
export function formatField(
  record: PersonRecord,
  classification: Classification,
  { control, constraints = {}, siblings, options = {} }: FieldContext,
): Formatted | undefined {
  const canonical = (trim: AddressTrim): string | undefined =>
    valueFor(record, classification, control, siblings, { trim, safePhones: options.safePhones });
  const whole = canonical(0);
  if (whole === undefined) return undefined;
  if (control.kind === 'choice') return { value: whole };

  const { fieldType } = classification;
  if (fieldType === 'password' || fieldType === 'passwordConfirm') {
    return passwordFor(record.passwordSeed, constraints);
  }

  const renderers = renderersFor(shapeOf(record, classification), classification.formatHints);
  const trims: readonly AddressTrim[] = TRIMMABLE.has(fieldType) ? [0, 1, 2] : [0];
  const seen = new Set<string>();
  const renderings: Rendering[] = [];
  for (const trim of trims) {
    const base = trim === 0 ? whole : canonical(trim);
    if (base === undefined || base === '') continue;
    for (const render of renderers) {
      const value = render(base);
      if (seen.has(value)) continue;
      seen.add(value);
      renderings.push({ value, trim });
    }
  }
  const fitted = fit(renderings, constraints);
  return bound(fitted, control, constraints);
}

// ---------------------------------------------------------------- renderings

interface Rendering {
  value: string;
  trim: AddressTrim;
}

/** What a value is made of, which decides the renderings it has. */
type Shape = 'kana' | 'digits' | 'text' | 'fixed';

const KANA_TYPES = new Set<FieldType>([
  'kanaFull',
  'kanaFamily',
  'kanaGiven',
  'addressKana',
  'companyKana',
]);
const DIGIT_TYPES = new Set<FieldType>(['phone', 'zip']);
/** JA values written in kanji and kana that may carry digits or spaces (building 203). */
const TEXT_TYPES = new Set<FieldType>([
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
/** Address lines that may drop their building, then their 番地, to fit. */
const TRIMMABLE = new Set<FieldType>(['street', 'city']);

function shapeOf(record: PersonRecord, { fieldType }: Classification): Shape {
  if (KANA_TYPES.has(fieldType)) return 'kana';
  if (DIGIT_TYPES.has(fieldType)) return 'digits';
  if (record.locale === 'ja' && TEXT_TYPES.has(fieldType)) return 'text';
  return 'fixed';
}

type Render = (value: string) => string;

const same: Render = (value) => value;
const noHyphens: Render = (value) => value.replace(/-/g, '');

/**
 * Every rendering a value of this shape may take, most preferred first. An
 * explicit label hint narrows the set; the label word's script and the
 * defaults (full-width katakana, half-width digits, hyphenated) only order it,
 * so a `pattern` probe can still pick a later one.
 */
function renderersFor(shape: Shape, hints: FormatHints): Render[] {
  switch (shape) {
    case 'kana': {
      const preferred: KanaScript = hints.labelScript ?? 'katakana';
      const scripts: KanaScript[] =
        hints.script === undefined
          ? [preferred, preferred === 'katakana' ? 'hiragana' : 'katakana']
          : [hints.script];
      const widths = hints.width === undefined ? (['full', 'half'] as const) : [hints.width];
      return scripts.flatMap((script) =>
        script === 'hiragana'
          ? [toHiragana]
          : widths.map((width) => (width === 'half' ? toHalfWidthKatakana : same)),
      );
    }
    case 'digits': {
      const widths = hints.width === undefined ? (['half', 'full'] as const) : [hints.width];
      const hyphens = hints.noHyphen ? [noHyphens] : [same, noHyphens];
      return widths.flatMap((width) =>
        hyphens.map((hyphen): Render => (value) => {
          const v = hyphen(value);
          return width === 'full' ? toFullWidthAscii(v) : toHalfWidthAscii(v);
        }),
      );
    }
    case 'text':
      switch (hints.width) {
        case 'full':
          return [toFullWidthAscii];
        case 'half':
          return [toHalfWidthAscii];
        default:
          return [same, toFullWidthAscii, toHalfWidthAscii];
      }
    case 'fixed':
      return [same];
  }
}

// ---------------------------------------------------------------- fitting

/**
 * The first rendering that matches the pattern and fits `maxlength`; else
 * the first that fits (pattern missed); else the preferred one truncated.
 */
function fit(renderings: readonly Rendering[], { maxLength, pattern }: Constraints): Formatted {
  const matches = patternTest(pattern);
  const fits = (value: string): boolean => maxLength === undefined || value.length <= maxLength;
  const chosen =
    renderings.find((r) => matches(r.value) && fits(r.value)) ??
    renderings.find((r) => fits(r.value));
  if (chosen !== undefined) {
    return withPattern({ value: chosen.value, ...shortened(chosen.trim) }, matches);
  }
  // Truncate the shortest whole rendering (no hyphens), so the most of the value survives.
  const untrimmed = renderings
    .filter((r) => r.trim === 0)
    .sort((a, b) => a.value.length - b.value.length);
  const preferred = untrimmed.find((r) => matches(r.value)) ?? untrimmed[0];
  const value = (preferred?.value ?? '').slice(0, maxLength);
  return withPattern({ value, adjusted: `truncated to maxlength ${String(maxLength)}` }, matches);
}

function shortened(trim: AddressTrim): Pick<Formatted, 'adjusted'> {
  switch (trim) {
    case 0:
      return {};
    case 1:
      return { adjusted: 'shortened: dropped the building' };
    case 2:
      return { adjusted: 'shortened: dropped the building and 番地' };
  }
}

function withPattern(formatted: Formatted, matches: (value: string) => boolean): Formatted {
  return matches(formatted.value) ? formatted : { ...formatted, invalid: PATTERN_MISS };
}

/** Whether a value meets the `pattern` attribute; always true without a usable one. */
function patternTest(pattern: string | undefined): (value: string) => boolean {
  const re = compilePattern(pattern);
  return (value) => re === undefined || re.test(value);
}

/**
 * The `pattern` attribute as the browser compiles it: the whole value, with
 * the `v` flag. A pattern that does not compile is ignored, as browsers do.
 */
export function compilePattern(pattern: string | undefined): RegExp | undefined {
  if (pattern === undefined) return undefined;
  try {
    return new RegExp(`^(?:${pattern})$`, 'v');
  } catch {
    return undefined;
  }
}

// ---------------------------------------------------------------- min / max / step

const NUMBER_TYPES = new Set(['number', 'range']);
const DATE_TYPES = new Set(['date', 'month', 'week', 'time', 'datetime-local']);

/** Clamp a number or date control's value into `[min, max]` (and onto `step`). */
function bound(formatted: Formatted, control: Control, constraints: Constraints): Formatted {
  if (control.kind !== 'text') return formatted;
  const { inputType } = control;
  if (NUMBER_TYPES.has(inputType)) {
    const n = Number(formatted.value);
    if (formatted.value === '' || !Number.isFinite(n)) return formatted;
    const { value, why } = boundNumber(n, constraints);
    return why === undefined ? formatted : withAdjustment(formatted, String(value), why);
  }
  if (DATE_TYPES.has(inputType)) {
    const { value, why } = boundDate(formatted.value, constraints);
    return why === undefined ? formatted : withAdjustment(formatted, value, why);
  }
  return formatted;
}

/** `formatted` with a new value, keeping any earlier adjustment reason. */
function withAdjustment(formatted: Formatted, value: string, why: string): Formatted {
  const adjusted = formatted.adjusted === undefined ? why : `${formatted.adjusted}; ${why}`;
  return { ...formatted, value, adjusted };
}

interface Bounded<T> {
  value: T;
  why?: string;
}

function boundNumber(n: number, { min, max, step }: Constraints): Bounded<number> {
  const lo = parseNumber(min);
  const hi = parseNumber(max);
  let value = n;
  let why: string | undefined;
  if (lo !== undefined && value < lo) {
    value = lo;
    why = `clamped to min ${String(lo)}`;
  } else if (hi !== undefined && value > hi) {
    value = hi;
    why = `clamped to max ${String(hi)}`;
  }
  const snapped = snap(value, lo ?? 0, parseStep(step), hi);
  if (snapped !== value) {
    value = snapped;
    why ??= `snapped to step ${step ?? ''}`;
  }
  return why === undefined ? { value } : { value, why };
}

/**
 * The nearest value `base + k·step`, kept at or below `hi`. `base` is `min`
 * when there is one, so stepping back down never goes below it.
 */
function snap(
  value: number,
  base: number,
  step: number | undefined,
  hi: number | undefined,
): number {
  if (step === undefined) return value;
  const decimals = Math.max(decimalsOf(step), decimalsOf(base));
  const round = (x: number): number => Number(x.toFixed(decimals));
  let snapped = round(base + Math.round((value - base) / step) * step);
  if (hi !== undefined && snapped > hi) snapped = round(snapped - step);
  return snapped;
}

function decimalsOf(n: number): number {
  return (String(n).split('.')[1] ?? '').length;
}

function parseNumber(raw: string | undefined): number | undefined {
  if (raw === undefined || raw.trim() === '') return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

/** A positive step, `undefined` for none (`any`) or one the browser would ignore; default 1. */
function parseStep(raw: string | undefined): number | undefined {
  if (raw === undefined) return 1;
  if (raw.trim().toLowerCase() === 'any') return undefined;
  const n = parseNumber(raw);
  return n !== undefined && n > 0 ? n : 1;
}

/** Same-format date strings (ISO date, month, time…) compare in calendar order. */
function boundDate(value: string, { min, max }: Constraints): Bounded<string> {
  if (min && value < min) return { value: min, why: `clamped to min ${min}` };
  if (max && value > max) return { value: max, why: `clamped to max ${max}` };
  return { value };
}

// ---------------------------------------------------------------- password

/**
 * The record's password at length `clamp(12, minlength, maxlength)`, with
 * every character class; up to 20 seeded attempts to meet `pattern`, else
 * the first attempt, reported invalid.
 */
function passwordFor(seed: number, { minLength, maxLength, pattern }: Constraints): Formatted {
  const length = Math.min(
    Math.max(PASSWORD_LENGTH, minLength ?? 0),
    maxLength ?? Number.POSITIVE_INFINITY,
  );
  const re = compilePattern(pattern);
  const attempts = passwordsFrom(seed, length, re === undefined ? 1 : PASSWORD_ATTEMPTS);
  const hit = attempts.find((attempt) => re === undefined || re.test(attempt));
  if (hit !== undefined) return { value: hit };
  return { value: attempts[0] ?? '', invalid: PATTERN_MISS };
}

// ---------------------------------------------------------------- generic fields

const GENERIC_DATE = '1990-04-05';
const GENERIC_NUMBER = 42;
const GENERIC_BY_TYPE: Readonly<Record<string, string>> = {
  email: 'lorem.ipsum@example.com',
  tel: '555-0100',
  url: 'https://example.com/',
  date: GENERIC_DATE,
  'datetime-local': `${GENERIC_DATE}T09:30`,
  month: GENERIC_DATE.slice(0, 7),
  week: '1990-W14',
  time: '09:30',
  color: '#336699',
};

/**
 * A value of the engine's choosing for a field the record holds nothing for:
 * `text` (repeated up to `minlength`, cut at `maxlength`), or a stand-in the
 * input type accepts, kept in `[min, max]` on `step`. No regex-driven
 * generation: a missed `pattern` is reported invalid.
 */
export function genericValue(control: Control, constraints: Constraints, text: string): Formatted {
  if (control.kind !== 'text') return { value: text };
  const { inputType } = control;
  const { minLength, maxLength } = constraints;
  let value: string;
  if (NUMBER_TYPES.has(inputType)) {
    value = String(genericNumber(inputType === 'range', constraints));
  } else if (DATE_TYPES.has(inputType)) {
    value = boundDate(GENERIC_BY_TYPE[inputType] ?? GENERIC_DATE, constraints).value;
  } else {
    value = GENERIC_BY_TYPE[inputType] ?? text;
    if (minLength !== undefined) while (value.length < minLength) value = `${value} ${text}`;
    if (maxLength !== undefined) value = value.slice(0, maxLength);
  }
  return patternTest(constraints.pattern)(value) ? { value } : { value, invalid: PATTERN_MISS };
}

/** A range sits mid-way (0–100 by default, like the browser); a number near 42. */
function genericNumber(isRange: boolean, constraints: Constraints): number {
  const lo = parseNumber(constraints.min) ?? (isRange ? 0 : undefined);
  const hi = parseNumber(constraints.max) ?? (isRange ? 100 : undefined);
  const start = isRange && lo !== undefined && hi !== undefined ? (lo + hi) / 2 : GENERIC_NUMBER;
  return boundNumber(start, constraints).value;
}
