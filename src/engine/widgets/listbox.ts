import {
  dispatchInput,
  focus,
  isHTMLElement,
  isVisible,
  key,
  normalize,
  pointerClick,
  setNativeValue,
  settle,
  textOf,
  waitFor,
} from '../dom';
import { chooseByLabel, picked, type DriveContext, type DriverResult } from '../outcome';

/** How long a popup is given to show its options after opening or filtering. */
export const OPTIONS_WAIT_MS = 1500;
/** How long a typed search is given to narrow the options to a match. */
const SEARCH_WAIT_MS = 800;

/**
 * Everything the shared pick routine needs to know about one listbox widget.
 * The generic ARIA driver derives a plan from ARIA alone; library adapters
 * override only the parts where their DOM differs.
 */
export interface ListboxPlan {
  /** Receives the full pointer sequence that opens the popup. */
  opener: HTMLElement;
  /** Receives keyboard events (ArrowDown to open, Escape to close). */
  keyTarget: HTMLElement;
  /** Typing here filters the options (searchable selects / autocompletes). */
  search?: HTMLInputElement | undefined;
  /** The options that are rendered and clickable right now. */
  options(): HTMLElement[];
  isSelected(option: HTMLElement): boolean;
  /** Read once the popup is open. */
  isMultiple(): boolean;
  /** Removes a multi-select's current values before picking (e.g. tag close buttons). */
  clear?(): Promise<void>;
  /** The text the widget shows for its committed value(s), for verification. */
  committed(): string;
  /**
   * The open list renders only a window of its options, so an option that is
   * not rendered may still exist. Read while the popup is open.
   */
  isVirtual?(): boolean;
}

/** Why a virtualized list without a search box got a rendered row instead of the record's value. */
export const VIRTUAL_REASON =
  'inconsistent with record: the list is virtualized and has no search; picked a rendered row';

/**
 * Open the popup, pick the option matching `want` (searching for it if the
 * widget is searchable and it isn't rendered), else a random rendered one,
 * close the popup and verify the widget shows the pick. A multi-select is
 * cleared first and ends up with exactly that one option.
 */
export async function pickFromListbox(plan: ListboxPlan, ctx: DriveContext): Promise<DriverResult> {
  const { want } = ctx;
  if (plan.clear) {
    await plan.clear();
    await settle();
  }

  let options = await open(plan);
  if (options === undefined)
    return { outcome: 'failed', value: want, reason: 'no options appeared' };

  if (plan.search !== undefined && !hasMatch(options, want)) {
    options = (await search(plan, plan.search, want)) ?? options;
  }

  if (plan.isMultiple()) {
    await deselectAll(plan);
    options = plan.options().length > 0 ? plan.options() : ((await open(plan)) ?? []);
  }

  const choice = chooseByLabel(options, optionLabels, ctx);
  if (choice === undefined)
    return { outcome: 'failed', value: want, reason: 'no options appeared' };
  const label = optionLabels(choice.item)[0] ?? '';
  // Unmatched without a search box: the wanted option may exist but not be rendered.
  const unreachable = !choice.matched && plan.search === undefined && (plan.isVirtual?.() ?? false);
  pointerClick(choice.item);
  await settle();
  await close(plan);

  if (!normalize(plan.committed()).includes(normalize(label))) {
    return {
      outcome: 'failed',
      value: label,
      reason: `widget does not show "${label}" after the click`,
    };
  }
  if (unreachable) return { outcome: 'adjusted', value: label, reason: VIRTUAL_REASON };
  return picked(label, choice.matched);
}

async function open(plan: ListboxPlan): Promise<HTMLElement[] | undefined> {
  const already = plan.options();
  if (already.length > 0) return already;
  pointerClick(plan.opener);
  const viaPointer = await waitForOptions(plan, OPTIONS_WAIT_MS);
  if (viaPointer !== undefined) return viaPointer;
  // APG keyboard fallback: Down Arrow opens the popup.
  focus(plan.keyTarget);
  key(plan.keyTarget, 'ArrowDown');
  return waitForOptions(plan, OPTIONS_WAIT_MS);
}

function waitForOptions(plan: ListboxPlan, timeoutMs: number): Promise<HTMLElement[] | undefined> {
  return waitFor(() => {
    const found = plan.options();
    return found.length > 0 ? found : undefined;
  }, timeoutMs);
}

async function search(
  plan: ListboxPlan,
  input: HTMLInputElement,
  want: string,
): Promise<HTMLElement[] | undefined> {
  typeQuery(input, want);
  const matched = await waitFor(() => {
    const found = plan.options();
    return hasMatch(found, want) ? found : undefined;
  }, SEARCH_WAIT_MS);
  if (matched !== undefined) return matched;
  // Nothing matched: clear the query so every option is offered again.
  typeQuery(input, '');
  await settle();
  return (await waitForOptions(plan, OPTIONS_WAIT_MS)) ?? (await open(plan));
}

function typeQuery(input: HTMLInputElement, query: string): void {
  focus(input);
  setNativeValue(input, query);
  dispatchInput(
    input,
    query === '' ? null : query,
    query === '' ? 'deleteContentBackward' : 'insertText',
  );
}

/**
 * Click every selected option of an open multi-select so it toggles off.
 * Some libraries close the popup after each click, so it is reopened as needed.
 */
async function deselectAll(plan: ListboxPlan): Promise<void> {
  const limit = plan.options().length;
  for (let i = 0; i < limit; i++) {
    const options = plan.options().length > 0 ? plan.options() : ((await open(plan)) ?? []);
    const selected = options.find((o) => plan.isSelected(o));
    if (selected === undefined) return;
    pointerClick(selected);
    await settle();
  }
}

/** Close a popup that is still open (multi-selects stay open after a pick). */
async function close(plan: ListboxPlan): Promise<void> {
  if (plan.options().length === 0) return;
  const active = plan.keyTarget.ownerDocument.activeElement;
  const target =
    active !== null && isHTMLElement(active) && active !== active.ownerDocument.body
      ? active
      : plan.keyTarget;
  key(target, 'Escape');
  if (target !== plan.keyTarget) key(plan.keyTarget, 'Escape');
  await settle();
}

function hasMatch(options: readonly HTMLElement[], want: string): boolean {
  const target = normalize(want);
  return (
    target !== '' && options.some((o) => optionLabels(o).some((l) => normalize(l).includes(target)))
  );
}

export function optionLabels(option: HTMLElement): string[] {
  const labels = [textOf(option)];
  const title = option.getAttribute('title');
  if (title) labels.push(title);
  return labels;
}

/**
 * A listbox renders only part of its options: some option's `aria-setsize`
 * (the list's full length) exceeds the `rendered` rows.
 */
export function isVirtualListbox(listbox: ParentNode | null, rendered: number): boolean {
  if (listbox === null) return false;
  const sizes = Array.from(listbox.querySelectorAll('[role=option][aria-setsize]'), (o) =>
    Number(o.getAttribute('aria-setsize')),
  );
  return sizes.some((size) => Number.isFinite(size) && size > rendered);
}

/** Visible, enabled elements matching `selector` under `root`. */
export function liveOptions(root: ParentNode | null, selector: string): HTMLElement[] {
  if (root === null) return [];
  return Array.from(root.querySelectorAll(selector)).filter(
    (o): o is HTMLElement =>
      isHTMLElement(o) && isVisible(o) && o.getAttribute('aria-disabled') !== 'true',
  );
}
