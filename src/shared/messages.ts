import * as v from 'valibot';
import { parseWith } from './parse';
import { PersonRecordSchema } from './record';
import { FieldResultSchema } from './report';

/** SW → content: fill every fillable field in this frame from `record`. */
export const FillFrameRequestSchema = v.object({
  type: v.literal('fill-frame'),
  record: PersonRecordSchema,
});
export type FillFrameRequest = v.InferOutput<typeof FillFrameRequestSchema>;

/** Content → SW: what the engine did in one frame. */
export const FillFrameResultSchema = v.object({
  url: v.string(),
  fields: v.array(FieldResultSchema),
});
export type FillFrameResult = v.InferOutput<typeof FillFrameResultSchema>;

export function parseFillFrameRequest(input: unknown): FillFrameRequest | undefined {
  return parseWith(FillFrameRequestSchema, input);
}

export function parseFillFrameResult(input: unknown): FillFrameResult | undefined {
  return parseWith(FillFrameResultSchema, input);
}
