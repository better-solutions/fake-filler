import * as v from 'valibot';
import { DecidedBySchema, FieldPartSchema, FieldTypeSchema } from './field-type';
import { FillScopeSchema } from './actions';
import { LocaleDecisionSchema } from './locale';
import { SeedSchema } from './record';
import { AppliedOverrideSchema, ShadowedOverrideSchema } from './overrides';
import { RuleRefSchema } from './rules';

/**
 * How one field came out of a fill.
 * - `filled`: the wanted value is in the field and the page kept it.
 * - `generic`: the field was filled, but with a value of the engine's choosing:
 *   no signal classified it, or the record holds nothing for its type.
 * - `adjusted`: the field was filled, but not with exactly the wanted value:
 *   it was shortened, truncated or clamped to the field's constraints, or no
 *   option matched it, so a fallback option was picked.
 * - `invalid`: the field was filled, but the value misses its `pattern` or
 *   the page marked it invalid (`:invalid`, `aria-invalid`); never retried.
 * - `failed`: every strategy ran and the page did not end up holding a value.
 * - `skipped`: the field was left alone on purpose; `reason` says why.
 */
export const FieldOutcomeSchema = v.picklist([
  'filled',
  'adjusted',
  'invalid',
  'generic',
  'failed',
  'skipped',
]);
export type FieldOutcome = v.InferOutput<typeof FieldOutcomeSchema>;

/** One field's line in the fill report. */
export const FieldResultSchema = v.object({
  /** Stable handle for the field: id, else name, else its position in the frame. Unique per frame. */
  key: v.string(),
  label: v.string(),
  value: v.string(),
  outcome: FieldOutcomeSchema,
  /**
   * What drove the field: a native control kind (`text`, `select`, …), a widget
   * adapter (`mui-select`, `antd-select`, …), or `generic-aria`.
   */
  driver: v.string(),
  /** What the classifier decided the field is; `generic` when no signal matched. */
  fieldType: FieldTypeSchema,
  /** Which part of a split value the field holds. */
  part: v.optional(FieldPartSchema),
  /** The signal that decided `fieldType`. */
  decidedBy: DecidedBySchema,
  /** The field rule that decided the field, when `decidedBy` is `rule`. */
  rule: v.optional(RuleRefSchema),
  /** Why the field was skipped or failed, or which fallback produced the value. */
  reason: v.optional(v.string()),
  /** The child frame the field is in; unset for the top frame. */
  frameId: v.optional(v.number()),
});
export type FieldResult = v.InferOutput<typeof FieldResultSchema>;

/** Per-fill result for a tab, shown in the popup. */
export const FillReportSchema = v.object({
  pageUrl: v.string(),
  filledAt: v.number(),
  /** The person record's seed: the same seed rebuilds the same person. */
  seed: SeedSchema,
  /** The fill's locale, and the field that upgraded it to JA if one did. */
  locale: LocaleDecisionSchema,
  /** What the fill touched; a page fill when unset. */
  scope: v.optional(FillScopeSchema),
  /** What the scope fell back to, e.g. no form around the focus. */
  note: v.optional(v.string()),
  fields: v.array(FieldResultSchema),
  /** Record overrides the person record was built with (`email ← override "QA catch-all"`). */
  overrides: v.optional(v.array(AppliedOverrideSchema)),
  /** Enabled overrides that lost to an earlier one for the same key. */
  shadowedOverrides: v.optional(v.array(ShadowedOverrideSchema)),
  /** Winning overrides left out because they rendered an invalid value for this person. */
  invalidOverrides: v.optional(v.array(AppliedOverrideSchema)),
  /** Enabled site rules for this origin that decided no field (page fills only). */
  unmatchedSiteRules: v.optional(v.array(RuleRefSchema)),
  /** Field rules that threw (an unusable selector), each listed once. */
  ruleErrors: v.optional(v.array(v.string())),
  /** Origins of frames the extension could not reach, for "Grant access". */
  unreachable: v.optional(v.array(v.string())),
  /** The team config the fill ran with, so mismatched versions show when fills are compared. */
  teamConfig: v.optional(
    v.nullable(v.object({ name: v.string(), exportedAt: v.string(), hash: v.string() })),
  ),
});
export type FillReport = v.InferOutput<typeof FillReportSchema>;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** How long ago a fill ran, for the report header: `just now`, `5 min ago`, `2 h ago`, `3 d ago`. */
export function describeAge(filledAt: number, now: number): string {
  const elapsed = now - filledAt;
  if (elapsed < MINUTE) return 'just now';
  if (elapsed < HOUR) return `${String(Math.floor(elapsed / MINUTE))} min ago`;
  if (elapsed < DAY) return `${String(Math.floor(elapsed / HOUR))} h ago`;
  return `${String(Math.floor(elapsed / DAY))} d ago`;
}

/** A row's outcome label: `filled`, or `skipped: disabled` / `failed: …` with the reason. */
export function describeOutcome({
  outcome,
  reason,
}: Pick<FieldResult, 'outcome' | 'reason'>): string {
  const withReason = outcome === 'skipped' || outcome === 'failed';
  return withReason && reason !== undefined ? `${outcome}: ${reason}` : outcome;
}
