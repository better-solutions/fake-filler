import type { Classification, DatePart, FieldPart } from '../shared/field-type';
import {
  displayName,
  formatHintsOfRule,
  textMatcher,
  type FieldRule,
  type RuleRef,
} from '../shared/rules';
import { normalizeLabel } from './classify/dictionary';

/** The bits of a detected field a rule is matched against. */
export interface RuleTarget {
  el: HTMLElement;
  label: string;
}

interface CompiledRule {
  rule: FieldRule;
  ref: RuleRef;
  test: (target: RuleTarget) => boolean;
}

/**
 * The user's field rules, compiled once per fill. Disabled rules are dropped;
 * the first enabled rule that matches a field wins. A rule whose selector
 * throws is reported once in `errors` and ignored from then on.
 */
export class RuleSet {
  readonly #rules: CompiledRule[];
  readonly #broken = new Set<string>();
  readonly #errors: string[] = [];

  constructor(rules: readonly FieldRule[]) {
    this.#rules = rules.filter((rule) => rule.enabled).flatMap((rule) => this.#compile(rule));
  }

  get errors(): readonly string[] {
    return this.#errors;
  }

  /** The first rule that matches the field, if any. */
  match(target: RuleTarget): { rule: FieldRule; ref: RuleRef } | undefined {
    for (const compiled of this.#rules) {
      if (this.#broken.has(compiled.rule.id)) continue;
      try {
        if (compiled.test(target)) return compiled;
      } catch (error) {
        this.#fail(compiled.ref, error);
      }
    }
    return undefined;
  }

  #compile(rule: FieldRule): CompiledRule[] {
    const ref: RuleRef = { id: rule.id, name: displayName(rule) };
    try {
      const { selector, label, name } = rule.match;
      if (selector === undefined && label === undefined && name === undefined) return [];
      const byLabel = label === undefined ? undefined : textMatcher(label);
      const byName = name === undefined ? undefined : textMatcher(name);
      const test = ({ el, label: text }: RuleTarget): boolean =>
        (selector === undefined || el.matches(selector)) &&
        (byLabel === undefined || byLabel(normalizeLabel(text))) &&
        (byName === undefined || namesOf(el).some(byName));
      return [{ rule, ref, test }];
    } catch (error) {
      this.#fail(ref, error);
      return [];
    }
  }

  #fail(ref: RuleRef, error: unknown): void {
    if (this.#broken.has(ref.id)) return;
    this.#broken.add(ref.id);
    const detail = error instanceof Error ? error.message : String(error);
    this.#errors.push(`rule "${ref.name}": ${detail}`);
  }
}

/** `name`, then `id`; empty ones left out. */
function namesOf(el: HTMLElement): string[] {
  return [el.getAttribute('name') ?? '', el.id].filter(Boolean);
}

/** The classification a matching rule gives a field, in place of the classifier's. */
export function ruleClassification(rule: FieldRule, own: Classification): Classification {
  const { action } = rule;
  if (action.kind !== 'type') {
    // A value or skip rule says nothing about the field's meaning.
    return { fieldType: 'generic', decidedBy: 'rule', formatHints: {} };
  }
  const formatHints = {
    ...own.formatHints,
    ...(action.format === undefined ? {} : formatHintsOfRule(action.format)),
  };
  const base: Classification = { fieldType: action.fieldType, decidedBy: 'rule', formatHints };
  return action.part === undefined ? base : { ...base, part: action.part };
}

const DATE_ORDER: readonly DatePart[] = ['year', 'month', 'day'];

/**
 * The parts of a split group a `type` rule without `part` formed: members in
 * DOM order; a 3-member birthdate is Y/M/D, anything else is sliced.
 */
export function rulePartsOf(fieldType: string, count: number): FieldPart[] {
  if (fieldType === 'birthdate' && count === 3) return [...DATE_ORDER];
  return Array.from({ length: count }, (_, index) => ({ index, of: count }));
}
