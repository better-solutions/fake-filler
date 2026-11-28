import * as v from 'valibot';

/**
 * How one field came out of a fill.
 * - `filled`: the wanted value is in the field and the page kept it.
 * - `generic`: the field was filled, but with a value of the engine's choosing
 *   (e.g. no option matched the wanted value, so a random one was picked).
 * - `failed`: every strategy ran and the page did not end up holding a value.
 * - `skipped`: the field was left alone on purpose; `reason` says why.
 */
export const FieldOutcomeSchema = v.picklist(['filled', 'generic', 'failed', 'skipped']);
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
  /** Why the field was skipped or failed, or which fallback produced the value. */
  reason: v.optional(v.string()),
});
export type FieldResult = v.InferOutput<typeof FieldResultSchema>;

/** Per-fill result for a tab, shown in the popup. */
export const FillReportSchema = v.object({
  pageUrl: v.string(),
  filledAt: v.number(),
  fields: v.array(FieldResultSchema),
});
export type FillReport = v.InferOutput<typeof FillReportSchema>;
