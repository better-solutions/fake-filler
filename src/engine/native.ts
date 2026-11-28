import {
  blur,
  dispatchChange,
  dispatchInput,
  focus,
  key,
  setNativeValue,
  settle,
  textOf,
  waitFor,
} from './dom';
import { chooseByLabel, NO_MATCH_REASON, type DriveContext, type DriverResult } from './outcome';

/** How long an empty select is given to load its options (e.g. country → prefecture). */
export const EMPTY_SELECT_WAIT_MS = 2000;

// ---------------------------------------------------------------- text-like

/**
 * Write the value between the events a real edit fires: focus → native setter
 * → input → change → blur. If the page did not keep the value (key-driven
 * masks ignore `input`), type it again one key at a time.
 */
export async function fillText(
  el: HTMLInputElement | HTMLTextAreaElement,
  want: string,
): Promise<DriverResult> {
  writeWithEvents(el, want);
  await settle();
  if (el.value === want) return { outcome: 'filled', value: want };

  typePerKey(el, want);
  await settle();
  if (el.value === want) return { outcome: 'filled', value: want, reason: 'typed per key' };
  if (sameDigits(el.value, want)) {
    return { outcome: 'filled', value: el.value, reason: 'page reformatted the value' };
  }
  return { outcome: 'failed', value: want, reason: `page kept ${JSON.stringify(el.value)}` };
}

export function writeWithEvents(el: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  focus(el);
  setNativeValue(el, value);
  dispatchInput(el, value);
  dispatchChange(el);
  blur(el);
}

function typePerKey(el: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  focus(el);
  setNativeValue(el, '');
  dispatchInput(el, null, 'deleteContentBackward');
  for (const char of value) {
    // A key-driven mask handles the keydown itself and cancels the default
    // action; the character is only inserted when the page let it through.
    const accepted = key(el, char, 'keydown') && key(el, char, 'keypress');
    if (accepted) {
      setNativeValue(el, el.value + char);
      dispatchInput(el, char);
    }
    key(el, char, 'keyup');
  }
  dispatchChange(el);
  blur(el);
}

function sameDigits(actual: string, want: string): boolean {
  const digits = (s: string): string => s.replace(/\D/g, '');
  return digits(want) !== '' && digits(actual) === digits(want);
}

// ---------------------------------------------------------------- checkbox / radio

export async function fillCheckbox(el: HTMLInputElement, want: boolean): Promise<DriverResult> {
  focus(el);
  if (el.checked !== want) el.click();
  blur(el);
  await settle();
  return el.checked === want
    ? { outcome: 'filled', value: String(want) }
    : { outcome: 'failed', value: String(want), reason: 'checked state did not change' };
}

/** Check the radio matching `want` by value or label, else a random one. */
export async function fillRadioGroup(
  group: readonly HTMLInputElement[],
  { want, pick }: DriveContext,
): Promise<DriverResult> {
  const choice = chooseByLabel(group, radioLabels, want, pick);
  if (choice === undefined) return { outcome: 'failed', value: want, reason: 'empty radio group' };
  const radio = choice.item;
  focus(radio);
  if (!radio.checked) radio.click();
  blur(radio);
  await settle();
  const value = radioLabels(radio)[0] ?? radio.value;
  if (!radio.checked) return { outcome: 'failed', value, reason: 'radio did not stay checked' };
  return choice.matched
    ? { outcome: 'filled', value }
    : { outcome: 'generic', value, reason: NO_MATCH_REASON };
}

function radioLabels(radio: HTMLInputElement): string[] {
  return [...Array.from(radio.labels ?? [], (label) => textOf(label)), radio.value];
}

// ---------------------------------------------------------------- select

function selectableOptions(select: HTMLSelectElement): HTMLOptionElement[] {
  return Array.from(select.options).filter((o) => !o.disabled && o.value !== '');
}

/**
 * Select the option matching `want`, else a random one. A `multiple` select
 * is cleared first and gets exactly one option. An empty select is polled
 * briefly because dependent selects load their options after a sibling changes.
 */
export async function fillSelect(
  select: HTMLSelectElement,
  { want, pick }: DriveContext,
  emptyWaitMs = EMPTY_SELECT_WAIT_MS,
): Promise<DriverResult> {
  const options = await waitFor(() => {
    const found = selectableOptions(select);
    return found.length > 0 ? found : undefined;
  }, emptyWaitMs);
  if (options === undefined)
    return { outcome: 'failed', value: want, reason: 'select has no options' };

  const choice = chooseByLabel(options, (o) => [textOf(o), o.value], want, pick);
  if (choice === undefined)
    return { outcome: 'failed', value: want, reason: 'select has no options' };
  const option = choice.item;

  focus(select);
  if (select.multiple) {
    for (const o of Array.from(select.options)) o.selected = false;
  }
  option.selected = true;
  dispatchInput(select, null);
  dispatchChange(select);
  blur(select);
  await settle();

  const value = textOf(option);
  const selected = Array.from(select.selectedOptions);
  if (selected.length !== 1 || selected[0] !== option) {
    return { outcome: 'failed', value, reason: 'page reverted the selection' };
  }
  return choice.matched
    ? { outcome: 'filled', value }
    : { outcome: 'generic', value, reason: NO_MATCH_REASON };
}
