import type { FieldResult } from '../shared/report';
import { detectFields, type Field, type Target } from './detect';
import { fillCheckbox, fillRadioGroup, fillSelect, fillText } from './native';
import { randomPick, type DriverResult, type Pick } from './outcome';
import { placeholderFor } from './placeholder';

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
  const pick = options.pick ?? randomPick;
  const results: FieldResult[] = [];
  for (const field of detectFields(doc)) {
    results.push(await fillField(field, options.text, pick));
  }
  return results;
}

async function fillField(field: Field, text: string, pick: Pick): Promise<FieldResult> {
  const head = { key: field.key, label: field.label, driver: field.target.kind };
  if (field.skip !== undefined) {
    return { ...head, value: '', outcome: 'skipped', reason: field.skip };
  }
  let result: DriverResult;
  try {
    result = await drive(field.target, text, pick);
  } catch (error) {
    result = { outcome: 'failed', value: '', reason: `threw: ${String(error)}` };
  }
  return { ...head, ...result };
}

function drive(target: Target, text: string, pick: Pick): Promise<DriverResult> {
  switch (target.kind) {
    case 'text':
      return fillText(target.el, placeholderFor(target.el, text));
    case 'checkbox':
      return fillCheckbox(target.el, true);
    case 'radio':
      return fillRadioGroup(target.group, { want: text, pick });
    case 'select':
      return fillSelect(target.el, { want: text, pick });
  }
}
