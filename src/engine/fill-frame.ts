import type { FieldResult } from '../shared/report';
import { detectFields, driverOf, type Field, type Target } from './detect';
import { escape } from './dom';
import { fillCheckbox, fillRadioGroup, fillSelect, fillText } from './native';
import { randomPick, type DriveContext, type DriverResult, type Pick } from './outcome';
import { placeholderFor } from './placeholder';
import type { WidgetAdapter } from './widgets/adapters';
import { fillGenericCombobox } from './widgets/generic-aria';

export interface FillOptions {
  /** Placeholder for text fields until the person record lands. */
  text: string;
  /** Chooses among options when none matches; random unless a test pins it. */
  pick?: Pick;
}

/**
 * Fill every field in one frame's document, one at a time in document order,
 * and report what happened to each. Never submits.
 */
export async function fillFrame(doc: Document, options: FillOptions): Promise<FieldResult[]> {
  const ctx: DriveContext = { want: options.text, pick: options.pick ?? randomPick };
  const results: FieldResult[] = [];
  for (const field of detectFields(doc)) {
    results.push(await fillField(field, ctx));
  }
  return results;
}

async function fillField(field: Field, ctx: DriveContext): Promise<FieldResult> {
  const head = { key: field.key, label: field.label, driver: driverOf(field.target) };
  if (field.skip !== undefined) {
    return { ...head, value: '', outcome: 'skipped', reason: field.skip };
  }
  try {
    return { ...head, ...(await drive(field.target, ctx)) };
  } catch (error) {
    return { ...head, outcome: 'failed', value: '', reason: `threw: ${String(error)}` };
  }
}

/** Drive one field; a widget result may override the driver (generic fallback). */
function drive(target: Target, ctx: DriveContext): Promise<DriverResult & { driver?: string }> {
  switch (target.kind) {
    case 'text':
      return fillText(target.el, placeholderFor(target.el, ctx.want));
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
