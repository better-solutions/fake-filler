import * as v from 'valibot';
import { parseWith } from './parse';
import { FillReportSchema } from './report';

/** What `storage.session` keeps for one tab until its next fill or until it closes. */
export const TabSessionSchema = v.object({
  report: FillReportSchema,
});
export type TabSession = v.InferOutput<typeof TabSessionSchema>;

export function tabSessionKey(tabId: number): string {
  return `tab:${String(tabId)}`;
}

export function parseTabSession(input: unknown): TabSession | undefined {
  return parseWith(TabSessionSchema, input);
}
