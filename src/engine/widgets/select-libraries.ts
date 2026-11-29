import { labelOf } from '../classify/signals';
import {
  blur,
  focus,
  isInput,
  isSelect,
  key,
  normalize,
  pointerClick,
  queryHTML,
  settle,
  textOf,
} from '../dom';
import { fillSelect } from '../native';
import type { WidgetAdapter } from './adapters';
import { genericPlan } from './generic-aria';
import { liveOptions, pickFromListbox, type ListboxPlan } from './listbox';

/**
 * A library that hides the page's original `<select>` behind a widget of its
 * own (Select2, Tom Select, Choices.js). The original is what the form
 * submits, so it is written first: native selection + `change`, which
 * jQuery-based libraries (Select2) listen to. Libraries that never read the
 * original back (Tom Select, Choices.js) still show their old value then, so
 * the pick is repeated through their own listbox, which writes the original too.
 */
interface EnhancedSelect {
  id: string;
  /** The widget the library renders; owns everything inside it. */
  rootSelector: string;
  original(root: HTMLElement): HTMLSelectElement | null;
  /** The labels of the value(s) the widget shows as selected. */
  shown(root: HTMLElement): string[];
  /** The library's own listbox, for when it did not pick the native write up. */
  plan?(root: HTMLElement): ListboxPlan | undefined;
}

function enhancedSelect(spec: EnhancedSelect): WidgetAdapter {
  const box = (root: HTMLElement): HTMLElement | null =>
    root.matches('[role=combobox]') ? root : queryHTML(root, '[role=combobox]');
  return {
    id: spec.id,
    rootSelector: spec.rootSelector,
    isDisabled: (root) => spec.original(root)?.disabled ?? false,
    labelOf(root) {
      const original = spec.original(root);
      const control = box(root);
      return (
        (original === null ? '' : labelOf(original)) || (control === null ? '' : labelOf(control))
      );
    },
    combobox: box,
    companions(root) {
      const original = spec.original(root);
      return original === null ? [] : [original];
    },
    async fill(root, ctx) {
      const original = spec.original(root);
      if (original === null) return { outcome: 'failed', value: ctx.want, reason: 'no <select>' };
      const native = await fillSelect(original, ctx);
      if (native.outcome === 'failed') return native;
      await settle();
      if (showsOnly(spec.shown(root), native.value)) return native;
      const plan = spec.plan?.(root);
      if (plan === undefined) {
        return {
          outcome: 'failed',
          value: native.value,
          reason: `widget does not show "${native.value}" after the change`,
        };
      }
      // Ask the library for exactly the option the native write chose.
      const viaUi = await pickFromListbox(plan, { ...ctx, want: native.value, synonyms: [] });
      if (viaUi.outcome === 'failed') return viaUi;
      if (!showsOnly(spec.shown(root), native.value) || !holdsOnly(original, native.value)) {
        return {
          outcome: 'failed',
          value: native.value,
          reason: `widget does not hold exactly "${native.value}"`,
        };
      }
      return native;
    },
  };
}

/** The widget shows exactly one value, `label` (a multi-select holds exactly that one). */
function showsOnly(shown: readonly string[], label: string): boolean {
  return shown.length === 1 && normalize(shown[0] ?? '') === normalize(label);
}

/** The original `<select>` submits exactly the option labelled `label`. */
function holdsOnly(select: HTMLSelectElement, label: string): boolean {
  const selected = Array.from(select.selectedOptions);
  return selected.length === 1 && normalize(textOf(selected[0])) === normalize(label);
}

function textsOf(root: HTMLElement, selector: string): string[] {
  return Array.from(root.querySelectorAll(selector), (el) => textOf(el)).filter(Boolean);
}

/** Delete a multi-select's items with Backspace in its search input. */
async function backspaceAll(input: HTMLElement, items: () => number): Promise<void> {
  for (let i = items(); i > 0; i--) {
    focus(input);
    key(input, 'Backspace');
    await settle();
    if (items() >= i) return;
  }
}

/** The original `<select>` a library inserted its widget right after. */
function previousSelect(root: HTMLElement): HTMLSelectElement | null {
  const prev = root.previousElementSibling;
  return prev !== null && isSelect(prev) ? prev : null;
}

// ---------------------------------------------------------------- Select2

/** Select2 re-renders on the original's jQuery `change`; no UI path is needed. */
export const select2: WidgetAdapter = enhancedSelect({
  id: 'select2',
  rootSelector: 'select.select2-hidden-accessible + .select2-container',
  original: previousSelect,
  shown: (root) =>
    root.querySelector('.select2-selection--multiple') === null
      ? textsOf(root, '.select2-selection__rendered:not(:has(.select2-selection__placeholder))')
      : textsOf(root, '.select2-selection__choice__display'),
});

// ---------------------------------------------------------------- Tom Select

export const tomSelect: WidgetAdapter = enhancedSelect({
  id: 'tom-select',
  rootSelector: 'select.tomselected + .ts-wrapper',
  original: previousSelect,
  shown: (root) => tomItems(root),
  plan(root) {
    const input = root.querySelector('.ts-control input');
    const control = queryHTML(root, '[role=combobox]');
    if (control === null || input === null || !isInput(input)) return undefined;
    const items = (): number => root.querySelectorAll('.ts-control > .item').length;
    return {
      ...genericPlan(control),
      search: input,
      // aria-selected marks the highlighted option, not a chosen one.
      isSelected: (option) => option.classList.contains('selected'),
      isMultiple: () => root.classList.contains('multi'),
      clear: async () => {
        if (!root.classList.contains('multi')) return;
        await backspaceAll(input, items);
        // Tom Select opens on focus; a still-focused input would not reopen.
        blur(input);
      },
      committed: () => tomItems(root).join(' '),
    };
  },
});

function tomItems(root: HTMLElement): string[] {
  return textsOf(root, '.ts-control > .item');
}

// ---------------------------------------------------------------- Choices.js

const CHOICES_SHOWN = '.choices__list--single, .choices__list--multiple';
const CHOICES_ROW =
  '.choices__item--choice.choices__item--selectable:not(.choices__placeholder):not(.is-disabled)';

export const choicesJs: WidgetAdapter = enhancedSelect({
  id: 'choices',
  rootSelector: '.choices:has(> .choices__inner > select.choices__input)',
  original(root) {
    const select = root.querySelector(':scope > .choices__inner > select.choices__input');
    return select !== null && isSelect(select) ? select : null;
  },
  shown: (root) => choicesShown(root),
  plan(root) {
    const multiple = root.dataset.type === 'select-multiple';
    const search = root.querySelector('input.choices__input');
    const input = search !== null && isInput(search) ? search : undefined;
    return {
      opener: root,
      keyTarget: input ?? root,
      search: input,
      options: () => liveOptions(root.querySelector('.choices__list--dropdown'), CHOICES_ROW),
      isSelected: (row) => row.classList.contains('is-selected'),
      isMultiple: () => multiple,
      clear: async () => {
        for (let i = 0; i < 100; i++) {
          const remove = root.querySelector('.choices__list--multiple .choices__button');
          if (remove === null) break;
          // Choices.js removes on mousedown.
          pointerClick(remove);
          await settle();
        }
        if (multiple && input !== undefined) {
          await backspaceAll(
            input,
            () => root.querySelectorAll('.choices__list--multiple .choices__item').length,
          );
        }
      },
      committed: () => choicesShown(root).join(' '),
    };
  },
});

/** The shown item labels, without the "Remove item" text of their buttons. */
function choicesShown(root: HTMLElement): string[] {
  const items = root.querySelectorAll(
    `:is(${CHOICES_SHOWN}) > .choices__item:not(.choices__placeholder)`,
  );
  return Array.from(items, (item) =>
    Array.from(item.childNodes)
      .filter((node) => node.nodeType === Node.TEXT_NODE)
      .map((node) => node.textContent)
      .join('')
      .trim(),
  );
}

export const SELECT_LIBRARY_ADAPTERS: readonly WidgetAdapter[] = [select2, tomSelect, choicesJs];
