import * as v from 'valibot';
import type { PersonRecord } from './record';
import { renderTemplate, unknownPlaceholders, type RuleIssue } from './rules';

/**
 * Record overrides: a whitelisted record key set from a value template. The
 * service worker applies them when it builds the record, so the override is
 * the canonical value every field, frame and same-person fill reads.
 */

export const OVERRIDE_KEYS = ['email', 'username', 'company', 'phone'] as const;
export const OverrideKeySchema = v.picklist(OVERRIDE_KEYS);
export type OverrideKey = v.InferOutput<typeof OverrideKeySchema>;

export const RecordOverrideSchema = v.object({
  id: v.pipe(v.string(), v.nonEmpty()),
  /** Blank means "generated from key and template". */
  name: v.string(),
  enabled: v.boolean(),
  key: OverrideKeySchema,
  template: v.string(),
});
export type RecordOverride = v.InferOutput<typeof RecordOverrideSchema>;

/** An override the fill applied, with the value it rendered. */
export const AppliedOverrideSchema = v.object({
  key: OverrideKeySchema,
  id: v.string(),
  name: v.string(),
  value: v.string(),
});
export type AppliedOverride = v.InferOutput<typeof AppliedOverrideSchema>;

/** An enabled override that lost to an earlier one for the same key. */
export const ShadowedOverrideSchema = v.object({
  key: OverrideKeySchema,
  id: v.string(),
  name: v.string(),
  /** The name of the override that won. */
  by: v.string(),
});
export type ShadowedOverride = v.InferOutput<typeof ShadowedOverrideSchema>;

export function generatedOverrideName({
  key,
  template,
}: Pick<RecordOverride, 'key' | 'template'>): string {
  return `${key} = ${template}`;
}

export function displayOverrideName(override: RecordOverride): string {
  const name = override.name.trim();
  return name === '' ? generatedOverrideName(override) : name;
}

const isEmail = (value: string): boolean => v.is(v.pipe(v.string(), v.email()), value);

/**
 * Save-time validation: unknown placeholders, an empty template, and an
 * `email` override that renders an invalid email for any of the sample people.
 */
export function validateOverride(
  override: RecordOverride,
  samples: readonly PersonRecord[],
  today: Date,
): RuleIssue[] {
  if (override.template.trim() === '') {
    return [{ path: 'template', message: 'Enter a value template' }];
  }
  const unknown = unknownPlaceholders(override.template);
  if (unknown.length > 0) {
    return unknown.map((name) => ({ path: 'template', message: `Unknown placeholder {${name}}` }));
  }
  if (override.key === 'email') {
    for (const sample of samples) {
      const rendered = renderTemplate(override.template, sample, today);
      if (!isEmail(rendered)) {
        return [
          { path: 'template', message: `Renders ${JSON.stringify(rendered)}, not a valid email` },
        ];
      }
    }
  }
  return [];
}

function withValue(record: PersonRecord, key: OverrideKey, value: string): PersonRecord {
  switch (key) {
    case 'email':
      return { ...record, email: value };
    case 'username':
      return { ...record, username: value };
    case 'phone':
      return { ...record, phone: value };
    case 'company':
      // Same spread on both arms: each locale's company shape must stay its own type.
      return record.locale === 'ja'
        ? { ...record, company: { ...record.company, name: value } }
        : { ...record, company: { ...record.company, name: value } };
  }
}

export interface OverrideResult {
  record: PersonRecord;
  applied: AppliedOverride[];
  shadowed: ShadowedOverride[];
}

/**
 * Apply the enabled overrides in list order: the first per key wins, later
 * ones for that key are shadowed. An email override that renders invalid for
 * this person (passed save-time checks with other samples) is left out.
 */
export function applyOverrides(
  base: PersonRecord,
  overrides: readonly RecordOverride[],
  today: Date,
): OverrideResult {
  let record = base;
  const applied: AppliedOverride[] = [];
  const shadowed: ShadowedOverride[] = [];
  for (const override of overrides) {
    if (!override.enabled) continue;
    const name = displayOverrideName(override);
    const winner = applied.find((o) => o.key === override.key);
    if (winner !== undefined) {
      shadowed.push({ key: override.key, id: override.id, name, by: winner.name });
      continue;
    }
    const value = renderTemplate(override.template, base, today);
    if (override.key === 'email' && !isEmail(value)) continue;
    record = withValue(record, override.key, value);
    applied.push({ key: override.key, id: override.id, name, value });
  }
  return { record, applied, shadowed };
}

// ---------------------------------------------------------------- list operations

export function upsertOverride(
  list: readonly RecordOverride[],
  override: RecordOverride,
): RecordOverride[] {
  return list.some((o) => o.id === override.id)
    ? list.map((o) => (o.id === override.id ? override : o))
    : [...list, override];
}

export type ParsedOverride = { ok: true; override: RecordOverride } | { ok: false; error: string };

export function parseOverrideJson(json: string): ParsedOverride {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, error: 'Not valid JSON' };
  }
  const result = v.safeParse(RecordOverrideSchema, raw);
  if (result.success) return { ok: true, override: result.output };
  const [issue] = result.issues;
  const path = v.getDotPath(issue) ?? '';
  return {
    ok: false,
    error: `Not a record override${path === '' ? '' : ` (${path})`}: ${issue.message}`,
  };
}

/** Enabled overrides that an earlier enabled override for the same key shadows, in list order. */
export function shadowedOverrides(list: readonly RecordOverride[]): ShadowedOverride[] {
  const winners = new Map<OverrideKey, string>();
  const shadowed: ShadowedOverride[] = [];
  for (const override of list) {
    if (!override.enabled) continue;
    const name = displayOverrideName(override);
    const by = winners.get(override.key);
    if (by === undefined) winners.set(override.key, name);
    else shadowed.push({ key: override.key, id: override.id, name, by });
  }
  return shadowed;
}
