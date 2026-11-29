import {
  blur,
  closestHTML,
  commitWithEnter,
  dispatchChange,
  dispatchInput,
  focus,
  isInput,
  pressKey,
  setNativeValue,
  settle,
  textOf,
} from '../dom';
import {
  formatFromPlaceholder,
  ISO_DATE,
  partsIn,
  probeCandidates,
  probeDate,
  readDate,
  renderDate,
  shownFormat,
  type DateFormat,
  type DateOrder,
  type ShownFormat,
} from '../format/date-format';
import type { DriveContext, DriverResult } from '../outcome';
import type { WidgetAdapter } from './adapters';

/**
 * Date widgets from the component libraries and the standalone date-picker
 * libraries. All but flatpickr take typed text in the format they display
 * (the text-date path); flatpickr's input is read-only and is set through
 * its own API in the page's MAIN world.
 */

/** The input a date adapter writes to (and classifies the field by). */
export function dateInputOf(root: HTMLElement, selector: string): HTMLInputElement | null {
  if (isInput(root)) return root;
  const input = root.querySelector(selector);
  return input !== null && isInput(input) ? input : null;
}

// ---------------------------------------------------------------- text-date path

/**
 * Type `iso` into a text date widget in the format it displays, and commit
 * it the way these widgets accept typed text: input, then Enter (with form
 * submission suppressed), change and blur.
 *
 * The format comes from the placeholder when it spells one out. Otherwise
 * the widget is probed with 31 December of the wanted year in each candidate
 * format until one round-trips — 31 is never a month, so a widget reading
 * day and month the other way round rejects it instead of storing a swapped
 * date — and the real date is then written in that format. The display is
 * read back after the write; a widget that does not show the date fails.
 */
export async function fillTextDate(
  input: HTMLInputElement,
  iso: string,
  { preferred = preferredOrder(input), keys = ['Enter'] }: TextDateOptions = {},
): Promise<DriverResult> {
  const commit = (text: string): Promise<void> => commitText(input, text, keys);
  if (!ISO_DATE.test(iso)) {
    return { outcome: 'failed', value: iso, reason: `not a date: ${JSON.stringify(iso)}` };
  }
  const placeholder = formatFromPlaceholder(placeholderOf(input));
  if (placeholder !== undefined) {
    return writeAndVerify(input, commit, iso, placeholder, placeholder, 'format from placeholder');
  }
  const probe = probeDate(iso);
  for (const candidate of probeCandidates(preferred)) {
    await commit(renderDate(probe, candidate));
    const shown = shownFormat(input.value, probe);
    if (shown === undefined) continue;
    const how = `format found by probe: ${nameOf(candidate)}`;
    return writeAndVerify(input, commit, iso, candidate, shown, how);
  }
  // Leave no probe behind in a widget that kept none of them.
  await commit('');
  return { outcome: 'failed', value: iso, reason: 'no date format round-tripped' };
}

export interface TextDateOptions {
  /** The order probed first; year first on a Japanese page, else US order. */
  preferred?: DateOrder;
  /**
   * Keys pressed to commit, Enter by default. vanillajs-datepicker takes Enter
   * on its open calendar as "pick the focused day", so it gets Escape first.
   */
  keys?: readonly CommitKey[];
}

async function writeAndVerify(
  input: HTMLInputElement,
  commit: (text: string) => Promise<void>,
  iso: string,
  format: DateFormat,
  shown: ShownFormat,
  how: string,
): Promise<DriverResult> {
  const text = renderDate(iso, format);
  await commit(text);
  if (readDate(input.value, shown) === iso) {
    return { outcome: 'filled', value: input.value, reason: how };
  }
  return {
    outcome: 'failed',
    value: text,
    reason: `${how}; widget kept ${JSON.stringify(input.value)}`,
  };
}

type CommitKey = 'Enter' | 'Escape';

async function commitText(
  input: HTMLInputElement,
  text: string,
  keys: readonly CommitKey[],
): Promise<void> {
  focus(input);
  replaceAllAnnounced(input, text);
  setNativeValue(input, text);
  dispatchInput(input, text);
  for (const name of keys) {
    // Enter goes out with form submission suppressed; the engine never submits.
    if (name === 'Enter') commitWithEnter(input);
    else pressKey(input, name);
  }
  dispatchChange(input);
  blur(input);
  await settle();
}

/**
 * Select the whole value and announce its replacement with `beforeinput`,
 * as typing over a selection does: segmented date masks (Vuetify's
 * v-date-input) read the edit range from it and drop input they did not see coming.
 */
function replaceAllAnnounced(input: HTMLInputElement, text: string): void {
  try {
    input.setSelectionRange(0, input.value.length);
  } catch {
    // Some input types have no selection; nothing to cover then.
  }
  input.dispatchEvent(
    new InputEvent('beforeinput', {
      bubbles: true,
      composed: true,
      cancelable: true,
      inputType: 'insertText',
      data: text,
    }),
  );
}

function placeholderOf(input: HTMLInputElement): string {
  return input.placeholder || (input.getAttribute('aria-placeholder') ?? '');
}

/** Year first on a Japanese page, US order elsewhere; the probe settles the rest. */
function preferredOrder(input: HTMLInputElement): DateOrder {
  const lang = input.closest('[lang]')?.getAttribute('lang') ?? '';
  return lang.toLowerCase().startsWith('ja') ? 'ymd' : 'mdy';
}

function nameOf({ order, separator }: DateFormat): string {
  const token = { y: 'YYYY', m: 'MM', d: 'DD' } as const;
  return partsIn(order)
    .map((part) => token[part])
    .join(separator);
}

/** Whether a widget's display holds `iso` in any format it might use. */
export function showsDate(value: string, iso: string): boolean {
  const formats: ShownFormat[] = [
    'named',
    ...(['ymd', 'mdy', 'dmy'] as const).map((order) => ({ order, separator: '/', pad: true })),
  ];
  return formats.some((format) => readDate(value, format) === iso);
}

// ---------------------------------------------------------------- adapters

interface DateAdapterSpec {
  id: string;
  rootSelector: string;
  /** The text input inside the root (the root itself for bare-input libraries). */
  inputSelector: string;
  isDisabled?: (root: HTMLElement) => boolean;
  labelOf?: (root: HTMLElement) => string;
  keys?: readonly CommitKey[];
}

function labelIn(root: HTMLElement, container: string, label: string): string {
  return textOf(closestHTML(root, container)?.querySelector(label));
}

/** The text of the `<label>`s pointing at the input; aria labels may be a library's own hint. */
function inputLabel(input: HTMLInputElement | null): string {
  return Array.from(input?.labels ?? [], (label) => textOf(label)).join(' ');
}

function inputDisabled(input: HTMLInputElement | null): boolean {
  return input !== null && (input.disabled || input.closest('[aria-disabled="true"]') !== null);
}

/** A date adapter on the text-date path. */
function textDateAdapter(spec: DateAdapterSpec): WidgetAdapter {
  const input = (root: HTMLElement): HTMLInputElement | null =>
    dateInputOf(root, spec.inputSelector);
  return {
    id: spec.id,
    rootSelector: spec.rootSelector,
    isDisabled: (root) => (spec.isDisabled?.(root) ?? false) || inputDisabled(input(root)),
    labelOf: (root) => (spec.labelOf?.(root) ?? '') || inputLabel(input(root)),
    combobox: () => null,
    date: { input },
    async fill(root, ctx) {
      const el = input(root);
      if (el === null) return noInput(ctx);
      return fillTextDate(el, ctx.want, spec.keys === undefined ? {} : { keys: spec.keys });
    },
  };
}

function noInput({ want }: DriveContext): DriverResult {
  return { outcome: 'failed', value: want, reason: 'no date input inside the widget' };
}

export const antdDate = textDateAdapter({
  id: 'antd-date',
  rootSelector: '.ant-picker:not(.ant-picker-range)',
  inputSelector: '.ant-picker-input > input',
  isDisabled: (root) => root.classList.contains('ant-picker-disabled'),
  labelOf: (root) => labelIn(root, '.ant-form-item', '.ant-form-item-label'),
});

export const elementDate = textDateAdapter({
  id: 'element-date',
  rootSelector: '.el-date-editor--date',
  inputSelector: 'input.el-input__inner',
  isDisabled: (root) => root.classList.contains('is-disabled'),
  labelOf: (root) => labelIn(root, '.el-form-item', '.el-form-item__label'),
});

/** MUI X pickers: the hidden input behind the section spans commits typed text. */
export const muiDate = textDateAdapter({
  id: 'mui-date',
  rootSelector: '.MuiPickersTextField-root',
  inputSelector: 'input.MuiPickersInputBase-input',
  isDisabled: (root) => root.querySelector('.Mui-disabled') !== null,
  labelOf: (root) => textOf(root.querySelector(':scope > label')),
});

export const vuetifyDate = textDateAdapter({
  id: 'vuetify-date',
  rootSelector: '.v-date-input',
  inputSelector: 'input',
  isDisabled: (root) => root.classList.contains('v-input--disabled'),
  labelOf: (root) =>
    textOf(root.querySelector('.v-field-label:not(.v-field-label--floating)')) ||
    textOf(root.querySelector('.v-label')),
});

export const reactDatepicker = textDateAdapter({
  id: 'react-datepicker',
  rootSelector: '.react-datepicker__input-container',
  inputSelector: 'input',
});

/** jQuery UI marks every input it binds with `hasDatepicker`. */
export const jqueryUiDatepicker = textDateAdapter({
  id: 'jquery-ui-datepicker',
  rootSelector: 'input.hasDatepicker',
  inputSelector: 'input',
});

/**
 * bootstrap-datepicker leaves no mark on the input, so its documented markup
 * is matched: the data API, the `.input-group.date` component and the
 * conventional `.datepicker` class.
 */
export const bootstrapDatepicker = textDateAdapter({
  id: 'bootstrap-datepicker',
  rootSelector: 'input[data-provide=datepicker], .input-group.date, input.datepicker',
  inputSelector: 'input',
});

/**
 * Pikaday marks a bound input only with its own aria-label, which it sets
 * the first time its calendar is drawn; before that the input is filled as
 * plain text.
 */
export const pikaday = textDateAdapter({
  id: 'pikaday',
  rootSelector: 'input[aria-label="Use the arrow keys to pick a date"]',
  inputSelector: 'input',
});

export const vanillajsDatepicker = textDateAdapter({
  id: 'vanillajs-datepicker',
  rootSelector: 'input.datepicker-input',
  inputSelector: 'input',
  keys: ['Escape', 'Enter'],
});

/**
 * flatpickr: the input is read-only and the state lives on the instance, so
 * the date is set with `setDate(date, true)` in the page's MAIN world, then
 * the display is read back. With `altInput` the visible input is the alt
 * one; the instance hangs off the hidden original next to it.
 */
export const flatpickrDate: WidgetAdapter = {
  id: 'flatpickr',
  rootSelector:
    'input.flatpickr-input:not([type=hidden]), input.flatpickr-input[type=hidden] + input',
  isDisabled: (root) => inputDisabled(dateInputOf(root, 'input')),
  // An alt input carries no label of its own; the original's labels name it.
  labelOf: (root) => inputLabel(dateInputOf(root, 'input')) || inputLabel(altOriginal(root)),
  combobox: () => null,
  companions: (root) => {
    const original = altOriginal(root);
    return original === null ? [] : [original];
  },
  date: { input: (root) => dateInputOf(root, 'input'), readOnlyOk: true },
  async fill(root, ctx) {
    const { want, mainWorld } = ctx;
    if (!ISO_DATE.test(want)) {
      return { outcome: 'failed', value: want, reason: `not a date: ${JSON.stringify(want)}` };
    }
    if (mainWorld === undefined) {
      return { outcome: 'failed', value: want, reason: 'no MAIN-world access for flatpickr' };
    }
    const outcome = await mainWorld.flatpickrSetDate(root, want);
    if (outcome !== 'set') return { outcome: 'failed', value: want, reason: outcome };
    await settle();
    const shown = dateInputOf(root, 'input')?.value ?? '';
    return showsDate(shown, want)
      ? { outcome: 'filled', value: shown, reason: 'flatpickr setDate' }
      : { outcome: 'failed', value: want, reason: `flatpickr shows ${JSON.stringify(shown)}` };
  },
};

/** The hidden original input a flatpickr `altInput` stands in for. */
function altOriginal(root: HTMLElement): HTMLInputElement | null {
  const prev = root.previousElementSibling;
  return prev !== null && isInput(prev) && prev.type === 'hidden' ? prev : null;
}

/** Date adapters in detection order. */
export const DATE_ADAPTERS: readonly WidgetAdapter[] = [
  antdDate,
  elementDate,
  muiDate,
  vuetifyDate,
  reactDatepicker,
  flatpickrDate,
  jqueryUiDatepicker,
  bootstrapDatepicker,
  pikaday,
  vanillajsDatepicker,
];
