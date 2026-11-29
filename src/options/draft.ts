import { FIELD_TYPES, type DatePart, type FieldPart, type FieldType } from '../shared/field-type';
import type { PersonRecord } from '../shared/record';
import {
  applicableFormats,
  formatHintsOfRule,
  renderTemplate,
  type FieldRule,
  type RuleAction,
  type RuleFormat,
  type RuleMatch,
} from '../shared/rules';
import { sitesOfText } from '../shared/sites';
import { formatField } from '../engine/format/format';

/**
 * What the rule editor's form holds: every input as a string, so a half-typed
 * rule can be kept; `ruleOf` turns it into a rule (blank inputs left out).
 */
export interface RuleDraft {
  id: string;
  name: string;
  enabled: boolean;
  /** Host patterns, one per line; blank means global. */
  sites: string;
  selector: string;
  label: string;
  nameMatch: string;
  action: RuleAction['kind'];
  fieldType: FieldType;
  /** `''` none; `year` / `month` / `day`; `slice` uses `partIndex` (1-based) of `partOf`. */
  part: '' | DatePart | 'slice';
  partIndex: string;
  partOf: string;
  script: '' | 'katakana' | 'hiragana';
  width: '' | 'full' | 'half';
  hyphens: '' | 'on' | 'off';
  date: string;
  template: string;
}

export const ACTION_KINDS = [
  'type',
  'value',
  'skip',
] as const satisfies readonly RuleAction['kind'][];
export const RULE_FIELD_TYPES = FIELD_TYPES.filter((type) => type !== 'generic');

export function emptyDraft(id: string, sites: readonly string[] = []): RuleDraft {
  return {
    id,
    name: '',
    enabled: true,
    sites: sites.join('\n'),
    selector: '',
    label: '',
    nameMatch: '',
    action: 'value',
    fieldType: 'email',
    part: '',
    partIndex: '1',
    partOf: '2',
    script: '',
    width: '',
    hyphens: '',
    date: '',
    template: '',
  };
}

export function draftOf(rule: FieldRule): RuleDraft {
  const draft: RuleDraft = {
    ...emptyDraft(rule.id),
    name: rule.name,
    enabled: rule.enabled,
    sites: (rule.sites ?? []).join('\n'),
    selector: rule.match.selector ?? '',
    label: rule.match.label ?? '',
    nameMatch: rule.match.name ?? '',
    action: rule.action.kind,
  };
  const { action } = rule;
  if (action.kind === 'value') draft.template = action.template;
  if (action.kind === 'type') {
    draft.fieldType = action.fieldType;
    const { part, format = {} } = action;
    if (typeof part === 'string') draft.part = part;
    if (typeof part === 'object') {
      draft.part = 'slice';
      draft.partIndex = String(part.index + 1);
      draft.partOf = String(part.of);
    }
    draft.script = format.script ?? '';
    draft.width = format.width ?? '';
    draft.hyphens = format.hyphens === undefined ? '' : format.hyphens ? 'on' : 'off';
    draft.date = format.date ?? '';
  }
  return draft;
}

export type DraftResult =
  { ok: true; rule: FieldRule } | { ok: false; path: string; message: string };

/** The rule a draft describes, or the first input that cannot be one. */
export function ruleOf(draft: RuleDraft): DraftResult {
  const match: RuleMatch = {};
  if (draft.selector.trim() !== '') match.selector = draft.selector.trim();
  if (draft.label.trim() !== '') match.label = draft.label.trim();
  if (draft.nameMatch.trim() !== '') match.name = draft.nameMatch.trim();
  const action = actionOf(draft);
  if (!action.ok) return action;
  const sites = sitesOfText(draft.sites);
  return {
    ok: true,
    rule: {
      id: draft.id,
      name: draft.name.trim(),
      enabled: draft.enabled,
      ...(sites.length === 0 ? {} : { sites }),
      match,
      action: action.action,
    },
  };
}

function actionOf(
  draft: RuleDraft,
): { ok: true; action: RuleAction } | { ok: false; path: string; message: string } {
  switch (draft.action) {
    case 'skip':
      return { ok: true, action: { kind: 'skip' } };
    case 'value':
      return { ok: true, action: { kind: 'value', template: draft.template } };
    case 'type': {
      const part = partOf(draft);
      if (part === null) {
        return { ok: false, path: 'action.part', message: 'Part must be 1 … N, with N at least 2' };
      }
      const format = formatOf(draft);
      return {
        ok: true,
        action: {
          kind: 'type',
          fieldType: draft.fieldType,
          ...(part === undefined ? {} : { part }),
          ...(Object.keys(format).length === 0 ? {} : { format }),
        },
      };
    }
  }
}

/** `undefined` for no part; `null` for a slice that makes no sense. */
function partOf(draft: RuleDraft): FieldPart | undefined | null {
  if (draft.part === '') return undefined;
  if (draft.part !== 'slice') return draft.part;
  const index = Number(draft.partIndex);
  const of = Number(draft.partOf);
  if (!Number.isInteger(index) || !Number.isInteger(of) || of < 2 || index < 1 || index > of) {
    return null;
  }
  return { index: index - 1, of };
}

/** Only the format options that apply to the field type are kept. */
function formatOf(draft: RuleDraft): RuleFormat {
  const allowed = applicableFormats(draft.fieldType);
  const format: RuleFormat = {};
  if (allowed.includes('script') && draft.script !== '') format.script = draft.script;
  if (allowed.includes('width') && draft.width !== '') format.width = draft.width;
  if (allowed.includes('hyphens') && draft.hyphens !== '') format.hyphens = draft.hyphens === 'on';
  if (allowed.includes('date') && draft.date.trim() !== '') format.date = draft.date.trim();
  return format;
}

/** What the rule would fill for this person, as the editor's sample shows it. */
export function sampleOf(rule: FieldRule, record: PersonRecord, today: Date): string {
  const { action } = rule;
  switch (action.kind) {
    case 'skip':
      return '(left untouched)';
    case 'value':
      return renderTemplate(action.template, record, today);
    case 'type': {
      const formatted = formatField(
        record,
        {
          fieldType: action.fieldType,
          ...(action.part === undefined ? {} : { part: action.part }),
          decidedBy: 'rule',
          formatHints: action.format === undefined ? {} : formatHintsOfRule(action.format),
        },
        { control: { kind: 'text', inputType: 'text' } },
      );
      return formatted?.value ?? `(no ${action.fieldType} in this record)`;
    }
  }
}
