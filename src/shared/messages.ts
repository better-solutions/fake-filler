import * as v from 'valibot';
import { FillScopeSchema } from './actions';
import { TypedFieldSchema } from './field-type';
import { LocaleSchema } from './locale';
import { parseWith } from './parse';
import { PersonRecordSchema, SeedSchema } from './record';
import { FieldResultSchema } from './report';
import { FieldRuleSchema } from './rules';

/**
 * SW → content: report the type of every field this frame would fill, so the
 * SW can resolve the fill's locale (a JA-only field anywhere forces JA)
 * before it builds the person record.
 */
export const ClassifyFrameRequestSchema = v.object({
  type: v.literal('classify-frame'),
  /** Only the fields this scope would fill count; the whole page when unset. */
  scope: v.optional(FillScopeSchema),
  /** The user's enabled field rules, in evaluation order. */
  rules: v.optional(v.array(FieldRuleSchema)),
});
export type ClassifyFrameRequest = v.InferOutput<typeof ClassifyFrameRequestSchema>;

/** Content → SW: the type (and split part) of each field in one frame, skipped fields left out. */
export const ClassifyFrameResultSchema = v.object({ fields: v.array(TypedFieldSchema) });
export type ClassifyFrameResult = v.InferOutput<typeof ClassifyFrameResultSchema>;

/** User settings that change how the format step renders values. */
export const FormatOptionsSchema = v.object({
  /** JA phones in reserved-looking ranges; off when unset. */
  safePhones: v.optional(v.boolean()),
});
export type FormatOptions = v.InferOutput<typeof FormatOptionsSchema>;

/** SW → content: fill every fillable field in this frame from `record`. */
export const FillFrameRequestSchema = v.object({
  type: v.literal('fill-frame'),
  record: PersonRecordSchema,
  options: v.optional(FormatOptionsSchema),
  /** The whole page when unset; form and field fills resolve around the focused element. */
  scope: v.optional(FillScopeSchema),
  /** The user's enabled field rules, in evaluation order. */
  rules: v.optional(v.array(FieldRuleSchema)),
});
export type FillFrameRequest = v.InferOutput<typeof FillFrameRequestSchema>;

/** Content → SW: what the engine did in one frame. */
export const FillFrameResultSchema = v.object({
  url: v.string(),
  fields: v.array(FieldResultSchema),
  /** What the scope fell back to, e.g. no form around the focus, or no field under the cursor. */
  note: v.optional(v.string()),
  /** Field rules that threw in this frame, each once. */
  ruleErrors: v.optional(v.array(v.string())),
});
export type FillFrameResult = v.InferOutput<typeof FillFrameResultSchema>;

/** Popup → content: scroll to, focus and flash the field the report knows as `key`. */
export const RevealFieldRequestSchema = v.object({
  type: v.literal('reveal-field'),
  key: v.string(),
});
export type RevealFieldRequest = v.InferOutput<typeof RevealFieldRequestSchema>;

/** Content → popup: whether the field is still on the page. */
export const RevealFieldResultSchema = v.object({ found: v.boolean() });
export type RevealFieldResult = v.InferOutput<typeof RevealFieldResultSchema>;

/** Every request the engine answers. */
export const EngineRequestSchema = v.variant('type', [
  ClassifyFrameRequestSchema,
  FillFrameRequestSchema,
  RevealFieldRequestSchema,
]);
export type EngineRequest = v.InferOutput<typeof EngineRequestSchema>;

export function parseEngineRequest(input: unknown): EngineRequest | undefined {
  return parseWith(EngineRequestSchema, input);
}

export function parseClassifyFrameResult(input: unknown): ClassifyFrameResult | undefined {
  return parseWith(ClassifyFrameResultSchema, input);
}

export function parseFillFrameRequest(input: unknown): FillFrameRequest | undefined {
  return parseWith(FillFrameRequestSchema, input);
}

export function parseFillFrameResult(input: unknown): FillFrameResult | undefined {
  return parseWith(FillFrameResultSchema, input);
}

export function parseRevealFieldResult(input: unknown): RevealFieldResult | undefined {
  return parseWith(RevealFieldResultSchema, input);
}

/**
 * Popup → SW: fill the tab's page again with its last person, after "Grant
 * access" opened frames the last fill could not reach.
 */
export const RefillRequestSchema = v.object({
  type: v.literal('refill'),
  tabId: v.number(),
});
export type RefillRequest = v.InferOutput<typeof RefillRequestSchema>;

/** SW → popup: whether the re-fill ran; the report itself arrives through `storage.session`. */
export const RefillResultSchema = v.object({
  ok: v.boolean(),
  error: v.optional(v.string()),
});
export type RefillResult = v.InferOutput<typeof RefillResultSchema>;

export function parseRefillRequest(input: unknown): RefillRequest | undefined {
  return parseWith(RefillRequestSchema, input);
}

export function parseRefillResult(input: unknown): RefillResult | undefined {
  return parseWith(RefillResultSchema, input);
}

/**
 * Engine → SW: set the flatpickr date on the element the engine marked with
 * `mark`, in the MAIN world of the frame that sent this.
 */
export const FlatpickrSetDateRequestSchema = v.object({
  type: v.literal('flatpickr-set-date'),
  mark: v.string(),
  iso: v.pipe(v.string(), v.isoDate()),
});
export type FlatpickrSetDateRequest = v.InferOutput<typeof FlatpickrSetDateRequestSchema>;

/** SW → engine: `'set'`, else why the date was not set. */
export const FlatpickrSetDateResultSchema = v.object({ outcome: v.string() });
export type FlatpickrSetDateResult = v.InferOutput<typeof FlatpickrSetDateResultSchema>;

export function parseFlatpickrSetDateRequest(input: unknown): FlatpickrSetDateRequest | undefined {
  return parseWith(FlatpickrSetDateRequestSchema, input);
}

export function parseFlatpickrSetDateResult(input: unknown): FlatpickrSetDateResult | undefined {
  return parseWith(FlatpickrSetDateResultSchema, input);
}

/**
 * Options page → SW: fill a tab's page with the person a seed rebuilds, in
 * this locale, under the user's current rules and overrides ("Re-fill from
 * seed" on the Tools page). The reply is a `RefillResult`.
 */
export const FillFromSeedRequestSchema = v.object({
  type: v.literal('fill-from-seed'),
  tabId: v.number(),
  seed: SeedSchema,
  locale: LocaleSchema,
});
export type FillFromSeedRequest = v.InferOutput<typeof FillFromSeedRequestSchema>;

export function parseFillFromSeedRequest(input: unknown): FillFromSeedRequest | undefined {
  return parseWith(FillFromSeedRequestSchema, input);
}
