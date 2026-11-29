import type { Classification } from '../shared/field-type';
import { classifyElement, classifyRadioGroup, GENERIC, labelOf } from './classify/signals';
import {
  closestHTML,
  isInput,
  isSelect,
  isTextArea,
  isHTMLElement,
  isVisible,
  rootNodeOf,
  textOf,
} from './dom';
import type { FieldRule, RuleRef } from '../shared/rules';
import { ruleClassification, rulePartsOf, type RuleSet } from './rules';
import { withSplitGroups } from './split';
import { deepElements } from './walk';
import {
  ADAPTERS,
  formItemLabel,
  POPUP_SELECTOR,
  UNSUPPORTED,
  type WidgetAdapter,
} from './widgets/adapters';

/** Where fields are looked for: a frame's document, or one shadow root in it. */
export type FieldRoot = Document | ShadowRoot;

/** What the engine will drive a detected field with. */
export type Target =
  | { kind: 'text'; el: HTMLInputElement | HTMLTextAreaElement }
  | { kind: 'checkbox'; el: HTMLInputElement }
  | { kind: 'radio'; group: HTMLInputElement[] }
  | { kind: 'select'; el: HTMLSelectElement }
  | { kind: 'widget'; adapter: WidgetAdapter; root: HTMLElement }
  | { kind: 'generic-aria'; combobox: HTMLElement }
  | { kind: 'unsupported'; widget: string };

export interface Field {
  /** Unique within the frame: id, else name, else position. */
  key: string;
  label: string;
  /** The element the field is anchored to (first radio of a group, widget root). */
  el: HTMLElement;
  target: Target;
  /** What the classifier decided the field is. */
  classification: Classification;
  /** Set when the field must be left alone; the reason goes into the report. */
  skip?: string;
  /** The field rule that decided the field, bypassing the classifier. */
  rule?: { rule: FieldRule; ref: RuleRef };
}

/** The report's `driver` for a target. */
export function driverOf(target: Target): string {
  switch (target.kind) {
    case 'widget':
      return target.adapter.id;
    case 'unsupported':
      return target.widget;
    default:
      return target.kind;
  }
}

/** Input types that are buttons, not fields. */
const BUTTON_TYPES = new Set(['submit', 'button', 'reset', 'image']);

interface Candidate {
  el: HTMLElement;
  target: Target;
  label: string;
  classification: Classification;
  skip: string | undefined;
}

/**
 * Find every field in the document, in document order, with its skip reason.
 * Widget roots are claimed first (unsupported widgets, then library adapters,
 * then any other ARIA combobox), so each root has exactly one owner and the
 * native inputs inside it are not filled on their own. Radios become one
 * field per group; anything inside an open popup is ignored.
 */
export function detectFields(doc: FieldRoot, rules?: RuleSet): Field[] {
  // One walk into every shadow root the frame's getter can open; its order is the page order.
  const all = deepElements(doc).filter(isHTMLElement);
  const order = new Map<Element, number>(all.map((el, index) => [el, index]));
  const select = (selector: string): HTMLElement[] => all.filter((el) => el.matches(selector));
  const owned: HTMLElement[] = [];
  const candidates: Candidate[] = [];
  const free = (el: HTMLElement): boolean =>
    el.closest(POPUP_SELECTOR) === null && !owned.some((root) => root.contains(el));
  const claim = (
    root: HTMLElement,
    target: Target,
    label: string,
    classification: Classification,
    skip: string | undefined,
  ): void => {
    owned.push(root);
    if (target.kind === 'widget') owned.push(...(target.adapter.companions?.(root) ?? []));
    candidates.push({ el: root, target, label, classification, skip });
  };

  for (const spec of UNSUPPORTED) {
    for (const root of select(spec.rootSelector).filter(free)) {
      claim(
        root,
        { kind: 'unsupported', widget: spec.name },
        labelOf(root) || formItemLabel(root),
        GENERIC,
        `unsupported widget: ${spec.name}`,
      );
    }
  }
  for (const adapter of ADAPTERS) {
    for (const root of select(adapter.rootSelector).filter(free)) {
      // A date widget is classified by its text input; the rest by their combobox.
      const dateInput = adapter.date?.input(root) ?? null;
      const control = adapter.combobox(root) ?? dateInput;
      const label = adapter.labelOf(root) || (control === null ? '' : labelOf(control));
      const disabled = adapter.isDisabled(root) || (control !== null && isDisabled(control));
      const classification = classifyElement(control ?? root, {
        labels: [adapter.labelOf(root)],
        names: [widgetKeyBase(root, adapter) ?? ''],
      });
      const readOnly = dateInput !== null && dateInput.readOnly && !adapter.date?.readOnlyOk;
      claim(
        root,
        { kind: 'widget', adapter, root },
        label,
        classification,
        readOnly && !disabled ? 'readonly' : widgetSkip(root, disabled),
      );
    }
  }
  for (const box of select('[role=combobox]').filter(free)) {
    // A native <select> may carry role=combobox; it is filled natively.
    if (isSelect(box)) continue;
    claim(
      box,
      { kind: 'generic-aria', combobox: box },
      labelOf(box),
      classifyElement(box),
      widgetSkip(box, isDisabled(box)),
    );
  }

  const seenRadios = new Set<HTMLInputElement>();
  for (const el of select('input, textarea, select').filter(free)) {
    const target = targetOf(el, seenRadios);
    if (target === undefined) continue;
    const label = target.kind === 'radio' ? groupLabel(target.group) : labelOf(el);
    candidates.push({
      el,
      target,
      label,
      classification: classifyNative(el, target, label),
      skip: skipReason(el),
    });
  }

  candidates.sort((a, b) => (order.get(a.el) ?? 0) - (order.get(b.el) ?? 0));
  const keys = new KeyAllocator();
  const fields = candidates.map(({ el, target, label, classification, skip }, index) => {
    const field: Field = {
      key: keys.claim(keyBase(el, target, index)),
      label,
      el,
      target,
      classification,
    };
    if (skip !== undefined) field.skip = skip;
    return field;
  });
  return withRuleGroups(withSplitGroups(rules === undefined ? fields : withRules(fields, rules)));
}

/**
 * Let the first matching rule decide each field. Fill-scope skips (hidden,
 * disabled, readonly, invisible) still win over the rule.
 */
function withRules(fields: readonly Field[], rules: RuleSet): Field[] {
  return fields.map((field) => {
    const hit = rules.match(field);
    if (hit === undefined) return field;
    const ruled: Field = {
      ...field,
      rule: hit,
      classification: ruleClassification(hit.rule, field.classification),
    };
    if (ruled.skip === undefined && hit.rule.action.kind === 'skip') {
      ruled.skip = `rule: ${hit.ref.name}`;
    }
    return ruled;
  });
}

/**
 * A `type` rule without `part` that matches several fields in one form makes
 * them one split group, parts in DOM order.
 */
function withRuleGroups(fields: readonly Field[]): Field[] {
  // Scope (form, else root) → rule id → the fields that rule claimed there.
  const groups = new Map<Node, Map<string, Field[]>>();
  for (const field of fields) {
    const hit = field.rule;
    if (hit?.rule.action.kind !== 'type' || hit.rule.action.part !== undefined) continue;
    if (field.skip !== undefined) continue;
    const scope = field.el.closest('form') ?? field.el.getRootNode();
    const byRule = groups.get(scope) ?? new Map<string, Field[]>();
    groups.set(scope, byRule);
    byRule.set(hit.ref.id, [...(byRule.get(hit.ref.id) ?? []), field]);
  }
  const parts = new Map<Field, Classification>();
  for (const members of [...groups.values()].flatMap((byRule) => [...byRule.values()])) {
    if (members.length < 2) continue;
    const fieldType = members[0]?.classification.fieldType ?? 'generic';
    rulePartsOf(fieldType, members.length).forEach((part, index) => {
      const member = members[index];
      if (member !== undefined) parts.set(member, { ...member.classification, part });
    });
  }
  return fields.map((field) => {
    const classification = parts.get(field);
    return classification === undefined ? field : { ...field, classification };
  });
}

function widgetSkip(root: HTMLElement, disabled: boolean): string | undefined {
  if (disabled) return 'disabled';
  if (!isVisible(root)) return 'invisible';
  return undefined;
}

/**
 * A widget's key base: the name of the form input it carries (what the page
 * submits), else the id of its combobox or root.
 */
function widgetKeyBase(root: HTMLElement, adapter?: WidgetAdapter): string | undefined {
  const own = root.getAttribute('name');
  if (isInput(root) && own) return own;
  const companion = adapter?.companions?.(root)[0]?.getAttribute('name');
  if (companion) return companion;
  const named = root.querySelector('input[name]:not([name=""])')?.getAttribute('name');
  if (named) return named;
  const dateInput = adapter?.date?.input(root);
  if (dateInput?.id) return dateInput.id;
  const box = root.matches('[role=combobox]') ? root : root.querySelector('[role=combobox][id]');
  return [box?.id, root.id].find((id) => id !== undefined && id !== '');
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

function classifyNative(el: HTMLElement, target: Target, label: string): Classification {
  switch (target.kind) {
    case 'radio':
      return classifyRadioGroup(label, target.group[0]?.name ?? '');
    case 'checkbox':
      // A checkbox holds a yes/no, never a person-record value.
      return GENERIC;
    default:
      return classifyElement(el);
  }
}

function groupLabel(group: readonly HTMLInputElement[]): string {
  const first = group[0];
  if (first === undefined) return '';
  const legend = closestHTML(first, 'fieldset')?.querySelector(':scope > legend');
  if (legend) return textOf(legend);
  return first.getAttribute('aria-label') ?? first.name;
}

function keyBase(el: HTMLElement, target: Target, index: number): string {
  if (target.kind === 'widget' || target.kind === 'unsupported') {
    const base = widgetKeyBase(el, target.kind === 'widget' ? target.adapter : undefined);
    if (base !== undefined) return base;
  }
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
