import * as v from 'valibot';
import { parseWith } from './parse';
import { PersonRecordSchema } from './record';
import { FillReportSchema } from './report';

/** What `storage.session` keeps for one tab until its next fill or until it closes. */
export const TabSessionSchema = v.object({
  /** The person the last fill used, so a later same-person fill can reuse it. */
  record: PersonRecordSchema,
  report: FillReportSchema,
});
export type TabSession = v.InferOutput<typeof TabSessionSchema>;

export function tabSessionKey(tabId: number): string {
  return `tab:${String(tabId)}`;
}

export function parseTabSession(input: unknown): TabSession | undefined {
  return parseWith(TabSessionSchema, input);
}
