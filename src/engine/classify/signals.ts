import type { Classification } from '../../shared/field-type';
import { byIdNear, isElement, isInput, isSelect, isTextArea, queryAllHTML, textOf } from '../dom';
import { classifySignals, NO_SIGNALS, type Signals } from './classify';

/** Anything a user can type into or pick from; text next to one of these belongs to it. */
const CONTROLS =
  'input:not([type=hidden]), select, textarea, button, [role=combobox], [contenteditable=true]';

/** Containers whose previous sibling is never a field's own label. */
const CLIMB_STOP = 'form, fieldset, table, tbody, thead, tfoot, tr, body';

/** How many single-control wrappers nearby-text search climbs out of. */
const MAX_CLIMB = 3;

/**
 * The field's label texts, strongest first and without repeats: `<label>`
 * elements, `aria-label`, `aria-labelledby`, then nearby text (the text just
 * before the control, also out of a wrapper that holds only this control —
 * which covers `<dt>`/`<dd>` and a table cell to the left).
 */
export function labelSources(el: HTMLElement): string[] {
  const sources: string[] = [];
  if (isInput(el) || isTextArea(el) || isSelect(el)) {
    sources.push(...Array.from(el.labels ?? [], (label) => ownLabelText(label, el)));
  }
  sources.push(el.getAttribute('aria-label')?.trim() ?? '');
  const labelledBy = el.getAttribute('aria-labelledby');
  if (labelledBy) {
    sources.push(
      labelledBy
        .split(/\s+/)
        .map((id) => textOf(byIdNear(el, id)))
        .filter(Boolean)
        .join(' '),
    );
  }
  sources.push(textBefore(el));
  return [...new Set(sources.filter(Boolean))];
}

/**
 * The label a user sees next to the field itself: its `<label>` elements,
 * else the text right before it. Attributes (aria-label, name, placeholder)
 * are not visible labels.
 */
export function visibleLabelOf(el: HTMLElement): string {
  if (isInput(el) || isTextArea(el) || isSelect(el)) {
    const own = Array.from(el.labels ?? [], (label) => ownLabelText(label, el)).find(Boolean);
    if (own !== undefined) return own;
  }
  return textBefore(el);
}

/** The text a user reads as the field's name: its strongest label source. */
export function labelOf(el: HTMLElement): string {
  return labelSources(el)[0] ?? '';
}

/** Extra evidence a caller knows better than the element itself (a widget's form-item label). */
export interface ExtraSignals {
  labels?: readonly string[];
  names?: readonly string[];
}

/** Pull the classifier's signals out of one control. */
export function signalsOf(el: HTMLElement, extra: ExtraSignals = {}): Signals {
  return {
    autocomplete: el.getAttribute('autocomplete') ?? '',
    inputType: isInput(el) ? el.type : undefined,
    labels: [...(extra.labels ?? []), ...labelSources(el)],
    names: [...(extra.names ?? []), el.getAttribute('name') ?? '', el.id],
    placeholder: el.getAttribute('placeholder') ?? '',
  };
}

export function classifyElement(el: HTMLElement, extra: ExtraSignals = {}): Classification {
  return classifySignals(signalsOf(el, extra));
}

/**
 * A radio group is classified by its group label and name only: each radio's
 * own label names an option ("Email", "Phone"), not the field.
 */
export function classifyRadioGroup(groupLabel: string, name: string): Classification {
  return classifySignals({ ...NO_SIGNALS, labels: [groupLabel], names: [name] });
}

/** What a field that no signal can describe (a checkbox, an unsupported widget) is. */
export const GENERIC: Classification = {
  fieldType: 'generic',
  decidedBy: 'generic',
  formatHints: {},
};

/** A label's text without the control it wraps (and the control's options). */
function ownLabelText(label: HTMLLabelElement, control: HTMLElement): string {
  return Array.from(label.childNodes)
    .filter((node) => node !== control && !(isElement(node) && node.contains(control)))
    .map((node) => textOf(node))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * The text right before the control (or a container of controls). Climbs out
 * of wrappers that hold no other control, so `<td>Email</td><td><input></td>`
 * and `<dt>`/`<dd>` pairs work. Stops at another control: text before that
 * belongs to it.
 */
export function textBefore(el: HTMLElement): string {
  let node: Element = el;
  for (let depth = 0; depth <= MAX_CLIMB; depth++) {
    for (let sibling = node.previousSibling; sibling !== null; sibling = sibling.previousSibling) {
      if (isElement(sibling)) {
        if (sibling.matches('script, style, template')) continue;
        if (sibling.matches(CONTROLS) || sibling.querySelector(CONTROLS) !== null) return '';
      }
      const text = textOf(sibling);
      if (text) return text;
    }
    const parent = node.parentElement;
    if (parent === null || parent.matches(CLIMB_STOP) || holdsOtherControl(parent, el)) return '';
    node = parent;
  }
  return '';
}

function holdsOtherControl(container: HTMLElement, el: HTMLElement): boolean {
  return queryAllHTML(container, CONTROLS).some(
    (control) => control !== el && !el.contains(control) && !control.contains(el),
  );
}
