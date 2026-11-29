import type { FieldType, TypedField } from '../shared/field-type';
import type { Locale } from '../shared/locale';
import type { PersonRecord } from '../shared/record';
import type { FieldResult } from '../shared/report';
import { checkboxState, renderTemplate } from '../shared/rules';
import { detectFields, driverOf, type Field, type FieldRoot, type Target } from './detect';
import { escape, isInput, isSelect, isTextArea } from './dom';
import { fillCheckbox, fillRadioGroup, fillSelect, fillText } from './native';
import {
  randomPick,
  type DriveContext,
  type DriverResult,
  type MainWorld,
  type Pick,
  type Wanted,
} from './outcome';
import type { RuleSet } from './rules';
import {
  compilePattern,
  formatField,
  genericValue,
  PATTERN_MISS,
  type Constraints,
  type FormatOptions,
  type Formatted,
} from './format/format';
import { ISO_DATE } from './format/date-format';
import { choiceFor, type Control } from './format/value';
import type { WidgetAdapter } from './widgets/adapters';
import { fillGenericCombobox } from './widgets/generic-aria';

export interface FillOptions {
  /** The person every field in this fill is filled from. */
  record: PersonRecord;
  /** Chooses among options when none matches; random unless a test pins it. */
  pick?: Pick;
  /** User settings that change how values render. */
  format?: FormatOptions | undefined;
  /** Which detected fields this fill touches; every field when unset. */
  inScope?: InScope | undefined;
  /** Reaches the page's MAIN world (flatpickr); such widgets fail without it. */
  mainWorld?: MainWorld | undefined;
  /** The user's field rules; checked before the classifier. */
  rules?: RuleSet | undefined;
  /** "Today", for a value template's `{date}`; the system clock when unset. */
  today?: Date | undefined;
}

/** Whether one detected field belongs to the fill's scope. */
export type InScope = (field: Field) => boolean;

const EVERY_FIELD: InScope = () => true;

/** What an unclassified text field gets, per locale; typed inputs get a value their type accepts. */
export const GENERIC_TEXT = { en: 'Lorem ipsum', ja: 'テスト' } as const satisfies Record<
  Locale,
  string
>;

/**
 * The type (and split part) of every field in this frame that a fill would
 * touch (skipped fields left out), in document order. The SW resolves the
 * fill's locale from these before it builds the person record.
 */
export function classifyFrame(
  doc: FieldRoot,
  inScope: InScope = EVERY_FIELD,
  rules?: RuleSet,
): TypedField[] {
  return detectFields(doc, rules)
    .filter((field) => field.skip === undefined && inScope(field))
    .map(({ classification: { fieldType, part } }) =>
      part === undefined ? { fieldType } : { fieldType, part },
    );
}

/**
 * Fill every field in one frame's document from the person record, one at a
 * time in document order, and report what happened to each. Never submits.
 */
export function fillFrame(
  doc: FieldRoot,
  { record, pick, format, inScope, mainWorld, rules, today = new Date() }: FillOptions,
): Promise<FieldResult[]> {
  let siblings: SiblingTypes | undefined;
  // What the first password / email field got, so its confirm field gets the same.
  const shared = new Map<FieldType, string>();
  return fillFields(
    doc,
    (field, fields) => {
      siblings ??= new SiblingTypes(fields);
      const { classification, target } = field;
      const action = field.rule?.rule.action;
      if (action?.kind === 'value') {
        return ruleValueAsk(target, renderTemplate(action.template, record, today));
      }
      const control = controlOf(target);
      const sharedKey = control.kind === 'text' ? SHARED[classification.fieldType] : undefined;
      const earlier = sharedKey === undefined ? undefined : shared.get(sharedKey);
      if (earlier !== undefined) return { want: earlier };
      const formatted = formatField(record, classification, {
        control,
        constraints: constraintsOf(target),
        siblings: siblings.of(field),
        ...(format === undefined ? {} : { options: format }),
      });
      if (formatted === undefined) return undefined;
      // A date widget holding something other than a date is filled with the generic date.
      if (control === DATE_CONTROL && !ISO_DATE.test(formatted.value)) return undefined;
      if (sharedKey !== undefined) shared.set(sharedKey, formatted.value);
      const asked = askedOf(formatted);
      return control.kind === 'choice' ? { ...asked, ...choiceFor(record, classification) } : asked;
    },
    pick,
    GENERIC_TEXT[record.locale],
    inScope,
    mainWorld,
    rules,
  );
}

/**
 * What a value rule asks of a field: its rendered value, written literally
 * (no format step). A text field truncates it to `maxlength` (adjusted) and
 * checks its `pattern` (invalid); a choice must match an option exactly.
 */
function ruleValueAsk(target: Target, value: string): Asked {
  if (target.kind !== 'text') return { want: value, exact: true };
  const { maxLength, pattern } = constraintsOf(target);
  const fits = maxLength === undefined || value.length <= maxLength;
  const want = fits ? value : value.slice(0, maxLength);
  const re = compilePattern(pattern);
  return {
    want,
    exact: true,
    ...(fits ? {} : { adjusted: `truncated to maxlength ${String(maxLength)}` }),
    ...(re === undefined || re.test(want) ? {} : { invalid: PATTERN_MISS }),
  };
}

/**
 * Field types whose later fields repeat what the first one got, so a confirm
 * field matches whatever constraints shaped the first (a `type=password`
 * confirm is classified `password`, so repeats count too).
 */
const SHARED: Partial<Record<FieldType, FieldType>> = {
  password: 'password',
  passwordConfirm: 'password',
  email: 'email',
  emailConfirm: 'email',
};

function askedOf({ value, adjusted, invalid }: Formatted): Asked {
  return {
    want: value,
    ...(adjusted === undefined ? {} : { adjusted }),
    ...(invalid === undefined ? {} : { invalid }),
  };
}

/**
 * The field types in each fill scope — the field's `<form>`, else the
 * document — so an address line knows which parts its siblings hold. Skipped
 * fields count (a readonly prefecture the page fills from the zip still
 * holds it); hidden inputs do not.
 */
class SiblingTypes {
  readonly #byScope = new Map<Node, Set<FieldType>>();

  constructor(fields: readonly Field[]) {
    for (const field of fields) {
      if (isInput(field.el) && field.el.type === 'hidden') continue;
      const scope = scopeOf(field);
      const types = this.#byScope.get(scope) ?? new Set<FieldType>();
      types.add(field.classification.fieldType);
      this.#byScope.set(scope, types);
    }
  }

  of(field: Field): ReadonlySet<FieldType> {
    return this.#byScope.get(scopeOf(field)) ?? new Set();
  }
}

function scopeOf(field: Field): Node {
  return field.el.closest('form') ?? field.el.getRootNode();
}

/**
 * What a fill asks of one field: the wanted value (with option synonyms for a
 * choice control), and whether the format step already had to adjust it or
 * knows it misses the field's pattern.
 */
export interface Asked extends Wanted {
  adjusted?: string;
  invalid?: string;
}

/**
 * What a fill wants in one field: a value, or an `Asked`; `undefined` when it
 * has nothing for it, and the field is filled generically.
 */
export type WantOf = (field: Field, fields: readonly Field[]) => string | Asked | undefined;

/** Fill every detected field with what `wantOf` asks for. */
export async function fillFields(
  doc: FieldRoot,
  wantOf: WantOf,
  pick: Pick = randomPick,
  genericText: string = GENERIC_TEXT.en,
  inScope: InScope = EVERY_FIELD,
  mainWorld?: MainWorld,
  rules?: RuleSet,
): Promise<FieldResult[]> {
  const results: FieldResult[] = [];
  // Every field stays visible to `wantOf`, so siblings outside the scope still shape values.
  const fields = detectFields(doc, rules);
  for (const field of fields.filter(inScope)) {
    results.push(
      await fillField(field, (f) => wantOf(f, fields), { pick, mainWorld }, genericText),
    );
  }
  return results;
}

async function fillField(
  field: Field,
  wantOf: (field: Field) => string | Asked | undefined,
  { pick, mainWorld }: { pick: Pick; mainWorld: MainWorld | undefined },
  genericText: string,
): Promise<FieldResult> {
  const { fieldType, part, decidedBy } = field.classification;
  const head = {
    key: field.key,
    label: field.label,
    driver: driverOf(field.target),
    fieldType,
    ...(part === undefined ? {} : { part }),
    decidedBy,
    ...(field.rule === undefined ? {} : { rule: field.rule.ref }),
  };
  if (field.skip !== undefined) {
    return { ...head, value: '', outcome: 'skipped', reason: field.skip };
  }
  const raw = wantOf(field);
  const asked: Asked | undefined = typeof raw === 'string' ? { want: raw } : raw;
  const { target } = field;
  const wanted =
    asked ?? askedOf(genericValue(controlOf(target), constraintsOf(target), genericText));
  try {
    const { adjusted, invalid, ...ctx } = wanted;
    const driven = await drive(target, {
      ...ctx,
      pick,
      ...(mainWorld === undefined ? {} : { mainWorld }),
    });
    const result = asked === undefined ? asGeneric(driven, fieldType) : driven;
    if (result.outcome === 'failed' && wanted.exact === true && target.kind !== 'checkbox') {
      return { ...head, ...result, reason: `rule: no option ${JSON.stringify(wanted.want)}` };
    }
    if (result.outcome === 'failed') return { ...head, ...result };
    return {
      ...head,
      ...withConstraintOutcome(result, adjusted, invalid ?? markedInvalid(target)),
    };
  } catch (error) {
    return { ...head, outcome: 'failed', value: '', reason: `threw: ${String(error)}` };
  }
}

/**
 * Fold what the format step (or the page) said about the value into the
 * driver's result: `invalid` wins over `adjusted`, which wins over
 * `filled` / `generic`; every reason is kept.
 */
function withConstraintOutcome<T extends DriverResult>(
  result: T,
  adjusted: string | undefined,
  invalid: string | undefined,
): T {
  const reason = [result.reason, adjusted, invalid].filter(Boolean).join('; ');
  const outcome =
    invalid !== undefined ? 'invalid' : adjusted !== undefined ? 'adjusted' : result.outcome;
  return reason === '' ? { ...result, outcome } : { ...result, outcome, reason };
}

export const MARKED_INVALID = 'page marked the value invalid';

/** Whether the page flags the filled control as invalid (`:invalid` or `aria-invalid`). */
function markedInvalid(target: Target): string | undefined {
  const el = controlElementOf(target);
  if (el === undefined) return undefined;
  const flagged =
    el.getAttribute('aria-invalid') === 'true' ||
    ((isInput(el) || isTextArea(el) || isSelect(el)) && el.matches(':invalid'));
  return flagged ? MARKED_INVALID : undefined;
}

function controlElementOf(target: Target): HTMLElement | undefined {
  switch (target.kind) {
    case 'text':
    case 'checkbox':
    case 'select':
      return target.el;
    case 'radio':
      return target.group[0];
    case 'widget':
      return (
        target.adapter.combobox(target.root) ??
        target.adapter.date?.input(target.root) ??
        target.root
      );
    case 'generic-aria':
      return target.combobox;
    case 'unsupported':
      return undefined;
  }
}

/** A date widget takes the ISO date, like a native `type=date`; its adapter renders it. */
const DATE_CONTROL: Control = { kind: 'text', inputType: 'date' };

function controlOf(target: Target): Control {
  if (target.kind === 'widget' && target.adapter.date !== undefined) return DATE_CONTROL;
  if (target.kind !== 'text') return { kind: 'choice' };
  const { el } = target;
  return { kind: 'text', inputType: isTextArea(el) ? 'textarea' : el.type };
}

/** A text control's own constraints; other controls have none the format step uses. */
function constraintsOf(target: Target): Constraints {
  if (target.kind !== 'text') return {};
  const { el } = target;
  const constraints: Constraints = {};
  if (el.maxLength >= 0) constraints.maxLength = el.maxLength;
  if (el.minLength >= 0) constraints.minLength = el.minLength;
  const attr = (name: string): string | undefined => el.getAttribute(name) ?? undefined;
  const pattern = isInput(el) ? attr('pattern') : undefined;
  if (pattern !== undefined) constraints.pattern = pattern;
  const min = attr('min');
  const max = attr('max');
  const step = attr('step');
  if (min !== undefined) constraints.min = min;
  if (max !== undefined) constraints.max = max;
  if (step !== undefined) constraints.step = step;
  return constraints;
}

/** A generic fill holds a value of the engine's choosing, so a success is reported `generic`. */
function asGeneric<T extends DriverResult>(result: T, fieldType: FieldType): T {
  if (result.outcome === 'failed') return result;
  const reason =
    fieldType === 'generic'
      ? 'no signal matched; filled by input type'
      : `the record has no ${fieldType}; filled by input type`;
  return { ...result, outcome: 'generic', reason };
}

/** Drive one field; a widget result may override the driver (generic fallback). */
function drive(target: Target, ctx: DriveContext): Promise<DriverResult & { driver?: string }> {
  switch (target.kind) {
    case 'text':
      return fillText(target.el, ctx.want);
    case 'checkbox':
      return fillCheckboxFor(target.el, ctx);
    case 'radio':
      return fillRadioGroup(target.group, ctx);
    case 'select':
      return fillSelect(target.el, ctx);
    case 'widget':
      return fillWidget(target.adapter, target.root, ctx);
    case 'generic-aria':
      return fillGenericCombobox(target.combobox, ctx);
    case 'unsupported':
      // Detection always marks these skipped; reaching here is a detection bug.
      return Promise.resolve({
        outcome: 'failed',
        value: '',
        reason: `unsupported widget: ${target.widget}`,
      });
  }
}

/** A checkbox is checked, unless a value rule says on/off. */
function fillCheckboxFor(
  el: HTMLInputElement,
  { want, exact }: DriveContext,
): Promise<DriverResult> {
  if (exact !== true) return fillCheckbox(el, true);
  const checked = checkboxState(want);
  if (checked === undefined) {
    return Promise.resolve({
      outcome: 'failed',
      value: want,
      reason: `rule: ${JSON.stringify(want)} is not on/off/true/false/1/0`,
    });
  }
  return fillCheckbox(el, checked);
}

/**
 * Fallback chain: the adapter fills and verifies; if it fails, the generic
 * ARIA driver tries once; if that fails too, Escape closes any open popup and
 * the field is reported failed.
 */
async function fillWidget(
  adapter: WidgetAdapter,
  root: HTMLElement,
  ctx: DriveContext,
): Promise<DriverResult & { driver: string }> {
  const viaAdapter = await adapter.fill(root, ctx);
  if (viaAdapter.outcome !== 'failed') return { ...viaAdapter, driver: adapter.id };
  const box = adapter.combobox(root);
  // Close the adapter's popup so the generic driver starts from a closed widget.
  escape(box ?? root);
  if (box !== null) {
    const viaGeneric = await fillGenericCombobox(box, ctx);
    if (viaGeneric.outcome !== 'failed') {
      return {
        ...viaGeneric,
        driver: 'generic-aria',
        reason: `${adapter.id} failed (${viaAdapter.reason ?? ''})`,
      };
    }
    escape(box);
  }
  return {
    outcome: 'failed',
    value: viaAdapter.value,
    driver: adapter.id,
    reason: `failed: ${adapter.id} → generic (${viaAdapter.reason ?? ''})`,
  };
}
