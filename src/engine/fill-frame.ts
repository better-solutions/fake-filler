import type { FieldType } from '../shared/field-type';
import type { Locale } from '../shared/locale';
import type { PersonRecord } from '../shared/record';
import type { FieldResult } from '../shared/report';
import { detectFields, driverOf, type Field, type Target } from './detect';
import { escape } from './dom';
import { fillCheckbox, fillRadioGroup, fillSelect, fillText } from './native';
import { randomPick, type DriveContext, type DriverResult, type Pick } from './outcome';
import { valueFor, type Control } from './format/value';
import { placeholderFor } from './placeholder';
import type { WidgetAdapter } from './widgets/adapters';
import { fillGenericCombobox } from './widgets/generic-aria';

export interface FillOptions {
  /** The person every field in this fill is filled from. */
  record: PersonRecord;
  /** Chooses among options when none matches; random unless a test pins it. */
  pick?: Pick;
}

/** What an unclassified text field gets, per locale; typed inputs get a value their type accepts. */
export const GENERIC_TEXT = { en: 'Lorem ipsum', ja: 'テスト' } as const satisfies Record<
  Locale,
  string
>;

/**
 * The type of every field in this frame that a fill would touch (skipped
 * fields left out), in document order. The SW resolves the fill's locale
 * from these before it builds the person record.
 */
export function classifyFrame(doc: Document): FieldType[] {
  return detectFields(doc)
    .filter((field) => field.skip === undefined)
    .map((field) => field.classification.fieldType);
}

/**
 * Fill every field in one frame's document from the person record, one at a
 * time in document order, and report what happened to each. Never submits.
 */
export function fillFrame(doc: Document, { record, pick }: FillOptions): Promise<FieldResult[]> {
  return fillFields(
    doc,
    (field) => valueFor(record, field.classification, controlOf(field.target)),
    pick,
    GENERIC_TEXT[record.locale],
  );
}

/**
 * What a fill wants in one field; `undefined` when it has nothing for it,
 * and the field is filled generically.
 */
export type WantOf = (field: Field) => string | undefined;

/** Fill every detected field with what `wantOf` asks for. */
export async function fillFields(
  doc: Document,
  wantOf: WantOf,
  pick: Pick = randomPick,
  genericText: string = GENERIC_TEXT.en,
): Promise<FieldResult[]> {
  const results: FieldResult[] = [];
  for (const field of detectFields(doc)) {
    results.push(await fillField(field, wantOf, pick, genericText));
  }
  return results;
}

async function fillField(
  field: Field,
  wantOf: WantOf,
  pick: Pick,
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
  };
  if (field.skip !== undefined) {
    return { ...head, value: '', outcome: 'skipped', reason: field.skip };
  }
  const want = wantOf(field);
  try {
    const generic = want === undefined ? genericText : undefined;
    const result = await drive(field.target, { want: want ?? '', pick }, generic);
    return { ...head, ...(want === undefined ? asGeneric(result, fieldType) : result) };
  } catch (error) {
    return { ...head, outcome: 'failed', value: '', reason: `threw: ${String(error)}` };
  }
}

function controlOf(target: Target): Control {
  if (target.kind !== 'text') return { kind: 'choice' };
  const { el } = target;
  return { kind: 'text', inputType: el.tagName === 'TEXTAREA' ? 'textarea' : el.type };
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

/**
 * Drive one field; a widget result may override the driver (generic fallback).
 * A text field with no wanted value gets `genericText`, or a stand-in its
 * input type accepts.
 */
function drive(
  target: Target,
  ctx: DriveContext,
  genericText: string | undefined,
): Promise<DriverResult & { driver?: string }> {
  switch (target.kind) {
    case 'text':
      return fillText(
        target.el,
        genericText === undefined ? ctx.want : placeholderFor(target.el, genericText),
      );
    case 'checkbox':
      return fillCheckbox(target.el, true);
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
