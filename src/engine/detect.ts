import {
  byIdNear,
  closestHTML,
  isElement,
  isHTMLElement,
  isInput,
  isSelect,
  isTextArea,
  isVisible,
  rootNodeOf,
  textOf,
} from './dom';

/** What the engine will drive a detected field with. */
export type Target =
  | { kind: 'text'; el: HTMLInputElement | HTMLTextAreaElement }
  | { kind: 'checkbox'; el: HTMLInputElement }
  | { kind: 'radio'; group: HTMLInputElement[] }
  | { kind: 'select'; el: HTMLSelectElement };

export interface Field {
  /** Unique within the frame: id, else name, else position. */
  key: string;
  label: string;
  /** The element the field is anchored to (first radio of a group). */
  el: HTMLElement;
  target: Target;
  /** Set when the field must be left alone; the reason goes into the report. */
  skip?: string;
}

/** Input types that are buttons, not fields. */
const BUTTON_TYPES = new Set(['submit', 'button', 'reset', 'image']);

/**
 * Find every field in the document, in document order, with its skip reason.
 * Radios become one field per group.
 */
export function detectFields(doc: Document): Field[] {
  const fields: Field[] = [];
  const seenRadios = new Set<HTMLInputElement>();
  const keys = new KeyAllocator();

  for (const el of Array.from(doc.querySelectorAll('input, textarea, select'))) {
    const target = targetOf(el, seenRadios);
    if (target === undefined || !isHTMLElement(el)) continue;
    const field: Field = {
      key: keys.claim(baseKey(el, fields.length)),
      label: target.kind === 'radio' ? groupLabel(target.group) : labelOf(el),
      el,
      target,
    };
    const skip = skipReason(el);
    if (skip !== undefined) field.skip = skip;
    fields.push(field);
  }
  return fields;
}

function targetOf(el: Element, seenRadios: Set<HTMLInputElement>): Target | undefined {
  if (isTextArea(el)) return { kind: 'text', el };
  if (isSelect(el)) return { kind: 'select', el };
  if (!isInput(el) || BUTTON_TYPES.has(el.type)) return undefined;
  if (el.type === 'checkbox') return { kind: 'checkbox', el };
  if (el.type === 'radio') return radioGroupOf(el, seenRadios);
  return { kind: 'text', el };
}

/** The radio's whole group (same name, same form); `undefined` once the group was seen. */
function radioGroupOf(
  radio: HTMLInputElement,
  seenRadios: Set<HTMLInputElement>,
): Target | undefined {
  if (seenRadios.has(radio)) return undefined;
  const scope: ParentNode = radio.form ?? rootNodeOf(radio);
  const group =
    radio.name === ''
      ? [radio]
      : Array.from(scope.querySelectorAll('input[type=radio]')).filter(
          (r): r is HTMLInputElement =>
            isInput(r) && r.name === radio.name && r.form === radio.form,
        );
  for (const member of group) seenRadios.add(member);
  return { kind: 'radio', group };
}

// ---------------------------------------------------------------- skip rules

function skipReason(el: HTMLElement): string | undefined {
  if (isInput(el) && el.type === 'hidden') return 'hidden input';
  if (isDisabled(el)) return 'disabled';
  if ((isInput(el) || isTextArea(el)) && el.readOnly && isTextLike(el)) return 'readonly';
  if (!isVisible(el)) return 'invisible';
  return undefined;
}

/** Disabled itself, by a disabled fieldset, or marked `aria-disabled`. */
export function isDisabled(el: HTMLElement): boolean {
  if (el.matches(':disabled')) return true;
  return el.closest('[aria-disabled="true"]') !== null;
}

function isTextLike(el: HTMLInputElement | HTMLTextAreaElement): boolean {
  return !isInput(el) || (el.type !== 'checkbox' && el.type !== 'radio');
}

// ---------------------------------------------------------------- labels and keys

/** The field's accessible-ish name: `<label>`, else `aria-label`, else `aria-labelledby`. */
export function labelOf(el: HTMLElement): string {
  if (isInput(el) || isTextArea(el) || isSelect(el)) {
    const fromLabels = Array.from(el.labels ?? [], (label) => ownLabelText(label, el)).filter(
      Boolean,
    );
    if (fromLabels.length > 0) return fromLabels.join(' ');
  }
  const aria = el.getAttribute('aria-label')?.trim();
  if (aria) return aria;
  const labelledBy = el.getAttribute('aria-labelledby');
  if (labelledBy) {
    const text = labelledBy
      .split(/\s+/)
      .map((id) => textOf(byIdNear(el, id)))
      .filter(Boolean)
      .join(' ');
    if (text) return text;
  }
  return '';
}

/** A label's text without the control it wraps (and the control's options). */
function ownLabelText(label: HTMLLabelElement, control: HTMLElement): string {
  return Array.from(label.childNodes)
    .filter((node) => node !== control && !(isElement(node) && node.contains(control)))
    .map((node) => textOf(node))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function groupLabel(group: readonly HTMLInputElement[]): string {
  const first = group[0];
  if (first === undefined) return '';
  const legend = closestHTML(first, 'fieldset')?.querySelector(':scope > legend');
  if (legend) return textOf(legend);
  return first.getAttribute('aria-label') ?? first.name;
}

function baseKey(el: HTMLElement, index: number): string {
  if (el.id) return el.id;
  const name = el.getAttribute('name');
  if (name) return name;
  return `#${String(index)}`;
}

/** Hands out unique keys: a repeated base gets `~2`, `~3`, … */
export class KeyAllocator {
  readonly #used = new Set<string>();

  claim(base: string): string {
    let candidate = base;
    for (let n = 2; this.#used.has(candidate); n++) candidate = `${base}~${String(n)}`;
    this.#used.add(candidate);
    return candidate;
  }
}
