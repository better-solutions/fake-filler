import { browser } from 'wxt/browser';
import { generate, type GenerateOptions } from '../generate';
import { DEFAULT_LOCALE, resolveLocale } from '../shared/locale';
import {
  parseClassifyFrameResult,
  parseFillFrameResult,
  type ClassifyFrameRequest,
  type FillFrameRequest,
} from '../shared/messages';
import type { FillReport } from '../shared/report';
import { tabSessionKey, type TabSession } from '../shared/session';

const TOP_FRAME_ID = 0;
const ENGINE_FILE = '/engine.js';

/** What a caller may pin; the locale is resolved from the page, not passed in. */
export type FillPageOptions = Omit<GenerateOptions, 'locale'> & {
  /** The "Safe phone numbers" setting; off when unset. */
  safePhones?: boolean | undefined;
};

/**
 * One fill, in pipeline order: classify the tab's fields → resolve the
 * locale (a JA-only field forces JA) → build one person record → fill from
 * it. Stores the record and report for the popup. Shared by the "Fill page"
 * command and the e2e test hook, which pins the seed and clock.
 */
export async function fillPage(tabId: number, options: FillPageOptions = {}): Promise<FillReport> {
  // Top frame only until frames land (ticket 10); a kana field in an iframe cannot upgrade yet.
  await browser.scripting.executeScript({
    target: { tabId, frameIds: [TOP_FRAME_ID] },
    files: [ENGINE_FILE],
  });

  const classifyRequest: ClassifyFrameRequest = { type: 'classify-frame' };
  const classified = parseClassifyFrameResult(
    await browser.tabs.sendMessage(tabId, classifyRequest, { frameId: TOP_FRAME_ID }),
  );
  if (classified === undefined) throw malformed(tabId);
  const decision = resolveLocale(DEFAULT_LOCALE, classified.fields);
  const { safePhones, ...generateOptions } = options;
  const record = generate({ ...generateOptions, locale: decision.locale });

  const request: FillFrameRequest = {
    type: 'fill-frame',
    record,
    ...(safePhones === undefined ? {} : { options: { safePhones } }),
  };
  const result = parseFillFrameResult(
    await browser.tabs.sendMessage(tabId, request, { frameId: TOP_FRAME_ID }),
  );
  if (result === undefined) throw malformed(tabId);

  const report: FillReport = {
    pageUrl: result.url,
    filledAt: Date.now(),
    seed: record.seed,
    locale: decision,
    fields: result.fields,
  };
  const session: TabSession = { record, report };
  await browser.storage.session.set({ [tabSessionKey(tabId)]: session });
  return report;
}

function malformed(tabId: number): Error {
  return new Error(`Engine reply for tab ${String(tabId)} is malformed`);
}

export async function forgetTab(tabId: number): Promise<void> {
  await browser.storage.session.remove(tabSessionKey(tabId));
}
