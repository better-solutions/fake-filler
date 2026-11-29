import {
  byIdNear,
  closestHTML,
  dispatchChange,
  dispatchInput,
  isInput,
  normalize,
  pointerClick,
  queryHTML,
  setNativeValue,
  settle,
  textOf,
} from '../dom';
import type { DriveContext, DriverResult } from '../outcome';
import { controlledListbox, genericPlan } from './generic-aria';
import { DATE_ADAPTERS } from './dates';
import { SELECT_LIBRARY_ADAPTERS } from './select-libraries';
import { isVirtualListbox, liveOptions, pickFromListbox, type ListboxPlan } from './listbox';

/**
 * A thin, library-specific driver for one kind of widget. It is found by DOM
 * detection (no version sniffing) and owns everything inside its root.
 */
export interface WidgetAdapter {
  id: string;
  /** Matches the widget's root element. */
  rootSelector: string;
  isDisabled(root: HTMLElement): boolean;
  labelOf(root: HTMLElement): string;
  /** The ARIA combobox inside the root, used by the generic fallback. */
  combobox(root: HTMLElement): HTMLElement | null;
  /**
   * Elements outside the root that belong to the widget (flatpickr's hidden
   * original input behind its `altInput`); never fields of their own. The
   * first one's `name` keys the field.
   */
  companions?(root: HTMLElement): HTMLElement[];
  /** Set on date adapters: the field holds a date, written through this input. */
  date?: {
    input(root: HTMLElement): HTMLInputElement | null;
    /** The input is read-only by design and filled through the library's API. */
    readOnlyOk?: boolean;
  };
  fill(root: HTMLElement, ctx: DriveContext): Promise<DriverResult>;
}

/** A widget the engine knowingly leaves alone; reported as unsupported. */
export interface UnsupportedWidget {
  name: string;
  rootSelector: string;
}

const ARIA_COMBOBOX = '[role=combobox]';

function combobox(root: HTMLElement): HTMLElement | null {
  return root.matches(ARIA_COMBOBOX) ? root : queryHTML(root, ARIA_COMBOBOX);
}

function textInput(root: HTMLElement): HTMLInputElement | undefined {
  const input = root.querySelector('input:not([type=hidden])');
  return input !== null && isInput(input) ? input : undefined;
}

function searchInput(root: HTMLElement): HTMLInputElement | undefined {
  const input = textInput(root);
  return input !== undefined && !input.readOnly ? input : undefined;
}

function labelIn(root: HTMLElement, container: string, label: string): string {
  return textOf(closestHTML(root, container)?.querySelector(label));
}

/** The label a component library's form item shows for the widget at `root`. */
export function formItemLabel(root: HTMLElement): string {
  return (
    labelIn(root, '.ant-form-item', '.ant-form-item-label') ||
    labelIn(root, '.el-form-item', '.el-form-item__label') ||
    labelIn(root, '.MuiFormControl-root', ':scope > label')
  );
}

/** Click every element matching `selector` under `root`, re-querying after each click. */
async function clickAll(root: HTMLElement, selector: string): Promise<void> {
  for (let i = 0; i < 100; i++) {
    // Close icons are often SVG, so any Element will do.
    const next = root.querySelector(selector);
    if (next === null) return;
    pointerClick(next);
    await settle();
  }
}

/** Write `value` into an input the library treats as browser autofill. */
async function writeAsAutofill(input: HTMLInputElement, value: string): Promise<void> {
  setNativeValue(input, value);
  dispatchInput(input, value);
  dispatchChange(input);
  await settle();
}

/** Plan for the generic driver with this adapter's overrides. */
function planFor(root: HTMLElement, overrides: Partial<ListboxPlan>): ListboxPlan | undefined {
  const box = combobox(root);
  if (box === null) return undefined;
  return { ...genericPlan(box), committed: () => textOf(root), ...overrides };
}

function noCombobox(want: string): DriverResult {
  return { outcome: 'failed', value: want, reason: 'no combobox inside the widget' };
}

// ---------------------------------------------------------------- MUI

/**
 * MUI Select: the hidden `.MuiSelect-nativeInput` commits an option `value`
 * (autofill support), so try that first; otherwise open the menu and click.
 */
export const muiSelect: WidgetAdapter = {
  id: 'mui-select',
  rootSelector: '.MuiInputBase-root:has(> input.MuiSelect-nativeInput)',
  isDisabled: (root) => root.classList.contains('Mui-disabled'),
  labelOf: (root) => labelIn(root, '.MuiFormControl-root', ':scope > label'),
  combobox,
  async fill(root, ctx) {
    const box = combobox(root);
    const native = root.querySelector('input.MuiSelect-nativeInput');
    if (box === null) return noCombobox(ctx.want);
    if (!box.classList.contains('MuiSelect-multiple') && native !== null && isInput(native)) {
      for (const value of new Set([ctx.want, ctx.want.toLowerCase()])) {
        if (value === '') continue;
        await writeAsAutofill(native, value);
        if (native.value === value && textOf(box) !== '') {
          return { outcome: 'filled', value: textOf(box), reason: 'hidden input' };
        }
      }
    }
    return pickFromListbox({ ...genericPlan(box), committed: () => textOf(box) }, ctx);
  },
};

/**
 * MUI Autocomplete: typed text alone never commits (clearOnBlur), so an option
 * is always clicked. Chips of a multiple autocomplete are deleted first.
 */
export const muiAutocomplete: WidgetAdapter = {
  id: 'mui-autocomplete',
  rootSelector: '.MuiAutocomplete-root',
  isDisabled: (root) => root.querySelector('.Mui-disabled') !== null,
  labelOf: (root) => labelIn(root, '.MuiFormControl-root, .MuiAutocomplete-root', 'label'),
  combobox,
  async fill(root, ctx) {
    const input = textInput(root);
    const plan = planFor(root, {
      search: input,
      clear: () => clickAll(root, '.MuiChip-deleteIcon'),
      committed: () => `${input?.value ?? ''} ${textOf(root)}`,
    });
    return plan === undefined ? noCombobox(ctx.want) : pickFromListbox(plan, ctx);
  },
};

// ---------------------------------------------------------------- Ant Design

const ANTD_ROW = '.ant-select-item-option:not(.ant-select-item-option-disabled)';

/**
 * antd Select: the `role=option` nodes live in a hidden mock listbox with no
 * click handlers; the real rows are `.ant-select-item-option` without a role.
 */
export const antdSelect: WidgetAdapter = {
  id: 'antd-select',
  rootSelector: '.ant-select',
  isDisabled: (root) => root.classList.contains('ant-select-disabled'),
  labelOf: (root) => labelIn(root, '.ant-form-item', '.ant-form-item-label'),
  combobox,
  async fill(root, ctx) {
    const box = combobox(root);
    if (box === null) return noCombobox(ctx.want);
    // Only the dropdown the combobox points at: another select's popup may
    // still be fading out and offer the same rows.
    const dropdown = (): HTMLElement | null => {
      const mock = controlledListbox(box);
      return mock === null ? null : closestHTML(mock, '.ant-select-dropdown');
    };
    const multiple = root.classList.contains('ant-select-multiple');
    const options = (): HTMLElement[] => liveOptions(dropdown(), ANTD_ROW);
    return pickFromListbox(
      {
        opener: root,
        keyTarget: box,
        search: searchInput(root),
        options,
        // The hidden mock listbox carries the full list's aria-setsize.
        isVirtual: () => isVirtualListbox(controlledListbox(box), options().length),
        isSelected: (row) => row.classList.contains('ant-select-item-option-selected'),
        isMultiple: () => multiple,
        clear: () => clickAll(root, '.ant-select-selection-item-remove'),
        committed: () => textOf(root),
      },
      ctx,
    );
  },
};

// ---------------------------------------------------------------- Vuetify

/**
 * Vuetify select/autocomplete/combobox: an untrusted `input`/`change` is taken
 * as autofill and selects the item whose title or value equals the text, so
 * try that first; otherwise open the menu (mousedown on `.v-field`) and click.
 */
export const vuetifySelect: WidgetAdapter = {
  id: 'vuetify-select',
  rootSelector: '.v-select, .v-autocomplete, .v-combobox',
  isDisabled: (root) => root.classList.contains('v-input--disabled'),
  labelOf: (root) =>
    textOf(root.querySelector('.v-field-label:not(.v-field-label--floating)')) ||
    textOf(root.querySelector('.v-label')),
  combobox,
  async fill(root, ctx) {
    const input = textInput(root);
    const box = combobox(root);
    if (box === null || input === undefined) return noCombobox(ctx.want);
    const selection = (): string => textOf(root.querySelector('.v-field__input'));
    const plan: ListboxPlan = {
      ...genericPlan(box),
      opener: queryHTML(root, '.v-field') ?? root,
      search: input.readOnly ? undefined : input,
      isSelected: (o) =>
        o.getAttribute('aria-selected') === 'true' || o.classList.contains('v-list-item--active'),
      committed: () => `${selection()} ${input.value}`,
    };
    if (ctx.want !== '') {
      await writeAsAutofill(input, ctx.want);
      // Exactly the wanted item: a multi-select holding others too goes the UI path.
      if (normalize(selection()) === normalize(ctx.want)) {
        return { outcome: 'filled', value: ctx.want, reason: 'autofill' };
      }
      // Leave no stray search text behind for the UI path.
      if (input.value !== '') await writeAsAutofill(input, '');
    }
    return pickFromListbox(plan, ctx);
  },
};

// ---------------------------------------------------------------- Element Plus

/** Element Plus select: opens on `click` of the wrapper (mousedown alone does nothing). */
export const elementSelect: WidgetAdapter = {
  id: 'element-select',
  rootSelector: '.el-select',
  isDisabled: (root) => root.querySelector('.el-select__wrapper.is-disabled') !== null,
  labelOf: (root) => labelIn(root, '.el-form-item', '.el-form-item__label'),
  combobox,
  async fill(root, ctx) {
    const box = combobox(root);
    if (box === null) return noCombobox(ctx.want);
    const popup = (): HTMLElement | null => {
      const id = box.getAttribute('aria-controls');
      return id === null ? null : byIdNear(box, id);
    };
    return pickFromListbox(
      {
        ...genericPlan(box),
        opener: queryHTML(root, '.el-select__wrapper') ?? root,
        search: searchInput(root),
        options: () => liveOptions(popup(), '.el-select-dropdown__item:not(.is-disabled)'),
        isSelected: (o) => o.classList.contains('is-selected'),
        isMultiple: () =>
          popup()?.querySelector('.el-select-dropdown.is-multiple') !== null ||
          root.querySelector('.el-tag') !== null,
        clear: () => clickAll(root, '.el-tag__close'),
        committed: () => textOf(root),
      },
      ctx,
    );
  },
};

/** Adapters in detection order; the first whose root selector matches owns the widget. */
export const ADAPTERS: readonly WidgetAdapter[] = [
  muiSelect,
  muiAutocomplete,
  antdSelect,
  vuetifySelect,
  elementSelect,
  ...SELECT_LIBRARY_ADAPTERS,
  ...DATE_ADAPTERS,
];

/**
 * Widgets left alone and reported. Checked before the adapters so e.g. antd's
 * Cascader (which is also an `.ant-select`) is never driven as a select.
 */
export const UNSUPPORTED: readonly UnsupportedWidget[] = [
  { name: 'cascader', rootSelector: '.ant-cascader, .el-cascader' },
  // Date inputs the date adapters cover are left out: single dates only.
  { name: 'date range', rootSelector: '.ant-picker-range, .el-range-editor' },
  {
    name: 'time picker',
    rootSelector: '.el-date-editor--time, .el-date-editor--timeselect, .el-date-editor--datetime',
  },
  { name: 'date widget', rootSelector: '.el-date-editor:not(.el-date-editor--date)' },
  {
    name: 'calendar',
    rootSelector: '.ant-picker-calendar, .el-calendar, .v-date-picker, .MuiDateCalendar-root',
  },
  {
    name: 'slider',
    rootSelector: '.MuiSlider-root, .ant-slider, .el-slider, .v-slider, [role=slider]',
  },
  { name: 'rating', rootSelector: '.MuiRating-root, .ant-rate, .el-rate, .v-rating' },
  {
    name: 'color picker',
    rootSelector: '.ant-color-picker-trigger, .el-color-picker, .v-color-picker',
  },
  { name: 'upload', rootSelector: '.ant-upload, .el-upload, .v-file-input, input[type=file]' },
];

/** Popup containers: whatever is inside them belongs to a widget, not the form. */
export const POPUP_SELECTOR = [
  // Choices.js puts role=listbox on its single-select widget root itself.
  '[role=listbox]:not(.choices)',
  '.ant-select-dropdown',
  '.ant-picker-dropdown',
  '.ant-cascader-dropdown',
  '.el-popper',
  '.v-menu',
  '.MuiPopover-root',
  '.MuiPopper-root',
  '.mat-mdc-select-panel',
  '.mat-mdc-autocomplete-panel',
  // Date-picker calendars (month/year selects and inputs of their own).
  '.ui-datepicker',
  'div.datepicker',
  '.pika-single',
  '.flatpickr-calendar',
  '.react-datepicker-popper',
  '.react-datepicker',
].join(', ');
