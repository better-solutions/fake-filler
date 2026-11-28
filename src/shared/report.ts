import * as v from 'valibot';

/** How one field came out of a fill. */
export const FieldOutcomeSchema = v.picklist(['filled', 'failed']);

/** One field's line in the fill report. */
export const FieldResultSchema = v.object({
  /** Stable handle for the field: id, else name, else its position in the frame. */
  key: v.string(),
  label: v.string(),
  value: v.string(),
  outcome: FieldOutcomeSchema,
});
export type FieldResult = v.InferOutput<typeof FieldResultSchema>;

/** Per-fill result for a tab, shown in the popup. */
export const FillReportSchema = v.object({
  pageUrl: v.string(),
  filledAt: v.number(),
  fields: v.array(FieldResultSchema),
});
export type FillReport = v.InferOutput<typeof FillReportSchema>;
