import { byIdNear, isInput, isVisible, queryAllHTML, queryHTML, textOf } from '../dom';
import type { DriveContext, DriverResult } from '../outcome';
import { liveOptions, pickFromListbox, type ListboxPlan } from './listbox';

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
  return {
    opener: combobox,
    keyTarget: combobox,
    search: searchable && isInput(combobox) ? combobox : undefined,
    options: () => liveOptions(controlledListbox(combobox), ARIA_OPTION),
    isSelected: (option) => option.getAttribute('aria-selected') === 'true',
    isMultiple: () => controlledListbox(combobox)?.getAttribute('aria-multiselectable') === 'true',
    committed: () => committedText(combobox),
  };
}

/** What a combobox shows: its own text/value plus its wrapper's (chips, value labels). */
function committedText(combobox: HTMLElement): string {
  const own = isInput(combobox) ? combobox.value : textOf(combobox);
  return `${own} ${textOf(combobox.parentElement)}`;
}

export function fillGenericCombobox(
  combobox: HTMLElement,
  ctx: DriveContext,
): Promise<DriverResult> {
  return pickFromListbox(genericPlan(combobox), ctx);
}
