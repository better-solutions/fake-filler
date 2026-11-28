import type { FieldResult } from '../shared/report';

type FrameWindow = Window & typeof globalThis;

/**
 * Fill every text input in one frame's document with `value`.
 *
 * Walking skeleton: only enabled, writable `<input type="text">` (or no/unknown
 * type) is a field, and every field gets the same value.
 */
export function fillFrame(doc: Document, value: string): FieldResult[] {
  const view = doc.defaultView;
  if (view === null) return [];
  const inputPrototype = view.HTMLInputElement.prototype;
  return textInputs(doc, view).map((el, index) => {
    simulateEdit(el, value, inputPrototype);
    return {
      key: el.id || el.name || `#${String(index)}`,
      label: labelOf(el),
      value,
      outcome: el.value === value ? 'filled' : 'failed',
    };
  });
}

function textInputs(doc: Document, view: FrameWindow): HTMLInputElement[] {
  return Array.from(doc.querySelectorAll('input')).filter(
    (el): el is HTMLInputElement =>
      el instanceof view.HTMLInputElement && el.type === 'text' && !el.disabled && !el.readOnly,
  );
}

/**
 * Write the value between the events a real user edit would fire. The write
 * goes through the prototype's `value` setter, bypassing any own-property
 * setter a framework installed on the element to track its value.
 */
function simulateEdit(el: HTMLInputElement, value: string, inputPrototype: HTMLInputElement): void {
  el.dispatchEvent(new FocusEvent('focus'));
  el.dispatchEvent(new FocusEvent('focusin', { bubbles: true, composed: true }));
  Reflect.set(inputPrototype, 'value', value, el);
  el.dispatchEvent(
    new InputEvent('input', {
      bubbles: true,
      composed: true,
      inputType: 'insertText',
      data: value,
    }),
  );
  el.dispatchEvent(new Event('change', { bubbles: true }));
  el.dispatchEvent(new FocusEvent('blur'));
  el.dispatchEvent(new FocusEvent('focusout', { bubbles: true, composed: true }));
}

/** Text of the element's first label, without the element's own text. */
function labelOf(el: HTMLInputElement): string {
  const label = el.labels?.[0];
  if (!label) return '';
  return Array.from(label.childNodes)
    .filter((node) => node !== el)
    .map((node) => node.textContent)
    .join('')
    .trim();
}
