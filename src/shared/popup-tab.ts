import * as v from 'valibot';
import { parseWith } from './parse';

const TabIdParamSchema = v.pipe(v.string(), v.regex(/^\d+$/), v.transform(Number), v.safeInteger());

/**
 * The tab the popup reports on when it is opened by URL with `?tabId=N`
 * (as the e2e suite does); `undefined` means "the active tab".
 */
export function tabIdFromSearch(search: string): number | undefined {
  return parseWith(TabIdParamSchema, new URLSearchParams(search).get('tabId'));
}
