import {
  byIdNear,
  focus,
  isInput,
  isVisible,
  key,
  queryAllHTML,
  queryHTML,
  settle,
  textOf,
} from '../dom';
import type { DriveContext, DriverResult } from '../outcome';
import { isVirtualListbox, liveOptions, pickFromListbox, type ListboxPlan } from './listbox';

/**
 * The popup a combobox controls: `aria-controls`/`aria-owns` resolved in the
 * combobox's tree scope (portals usually sit in `document.body`). Without an
 * id, the most recently added visible listbox. The reference is re-read every
 * time because many libraries set it only while the popup is open.
 */
export function controlledPopup(combobox: HTMLElement): HTMLElement | null {
  const ids = combobox.getAttribute('aria-controls') ?? combobox.getAttribute('aria-owns');
  for (const id of ids?.split(/\s+/).filter(Boolean) ?? []) {
    const hit = byIdNear(combobox, id);
    if (hit !== null) return hit;
  }
  // No reference: only an expanded combobox can be paired with a listbox.
  if (combobox.getAttribute('aria-expanded') !== 'true') return null;
  const visible = queryAllHTML(combobox.ownerDocument, '[role=listbox]').filter(isVisible);
  return visible.at(-1) ?? null;
}

/** The listbox inside (or equal to) the controlled popup. */
export function controlledListbox(combobox: HTMLElement): HTMLElement | null {
  const popup = controlledPopup(combobox);
  if (popup === null) return null;
  return popup.getAttribute('role') === 'listbox'
    ? popup
    : (queryHTML(popup, '[role=listbox]') ?? popup);
}

const ARIA_OPTION = '[role=option]';

/** A plan built from ARIA alone (APG combobox pattern). */
export function genericPlan(combobox: HTMLElement): ListboxPlan {
  const searchable =
    isInput(combobox) &&
    !combobox.readOnly &&
    ['list', 'both'].includes(combobox.getAttribute('aria-autocomplete') ?? '');
  const search = searchable && isInput(combobox) ? combobox : undefined;
  const options = (): HTMLElement[] => liveOptions(controlledListbox(combobox), ARIA_OPTION);
  return {
    opener: combobox,
    keyTarget: combobox,
    search,
    options,
    isSelected: (option) => option.getAttribute('aria-selected') === 'true',
    isMultiple: () => controlledListbox(combobox)?.getAttribute('aria-multiselectable') === 'true',
    committed: () => committedText(combobox),
    isVirtual: () => isVirtualListbox(controlledListbox(combobox), options().length),
    ...(search === undefined ? {} : { clear: () => backspaceValues(search) }),
  };
}

/**
 * Editable comboboxes (react-select, Downshift) delete their last value on
 * Backspace in an empty input, and a multi-select's listbox often lacks
 * `aria-multiselectable`. So values are deleted until the widget around the
 * combobox stops changing, which leaves the pick as the only value.
 */
async function backspaceValues(input: HTMLInputElement): Promise<void> {
  if (input.value !== '') return;
  const scope = widgetScope(input);
  for (let i = 0; i < 20; i++) {
    const before = textOf(scope);
    if (before === '') return;
    focus(input);
    key(input, 'Backspace');
    await settle();
    if (textOf(scope) === before) return;
  }
}

/** The largest ancestor of `combobox` that holds no other combobox (its widget). */
function widgetScope(combobox: HTMLElement): HTMLElement {
  let scope = combobox;
  for (let parent = combobox.parentElement; parent !== null; parent = parent.parentElement) {
    if (parent.matches('form, body, label, fieldset')) break;
    if (
      queryAllHTML(parent, '[role=combobox], input:not([type=hidden]), select, textarea').length > 1
    )
      break;
    scope = parent;
  }
  return scope;
}

/** What a combobox shows: its own text/value plus its widget's (chips, value labels). */
function committedText(combobox: HTMLElement): string {
  const own = isInput(combobox) ? combobox.value : textOf(combobox);
  return `${own} ${textOf(widgetScope(combobox))}`;
}

export function fillGenericCombobox(
  combobox: HTMLElement,
  ctx: DriveContext,
): Promise<DriverResult> {
  return pickFromListbox(genericPlan(combobox), ctx);
}
