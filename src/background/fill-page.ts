import { browser } from 'wxt/browser';
import { generate, type GenerateOptions } from '../generate';
import { resolveLocale, type Locale } from '../shared/locale';
import {
  parseClassifyFrameResult,
  parseFillFrameResult,
  type ClassifyFrameRequest,
  type FillFrameRequest,
} from '../shared/messages';
import type { FillReport } from '../shared/report';
import { tabSessionKey, type TabSession } from '../shared/session';
import {
  loadConfig,
  originOf,
  requestedLocale,
  updateConfig,
  withSiteLocale,
  warnSettings,
  type StoredConfig,
} from '../shared/settings';

const TOP_FRAME_ID = 0;
const ENGINE_FILE = '/engine.js';

/**
 * What a caller may pin. The locale comes from the settings and the page,
 * unless the fill is a "Fill page as" one.
 */
export type FillPageOptions = Omit<GenerateOptions, 'locale'> & {
  /** "Fill page as JA/EN": saved as the tab origin's locale, then used for this fill. */
  fillAs?: Locale | undefined;
  /** Overrides the stored "Safe phone numbers" setting (the e2e hook pins it). */
  safePhones?: boolean | undefined;
};

/**
 * One fill, in pipeline order: classify the tab's fields → resolve the
 * locale (a JA-only field forces JA) → build one person record → fill from
 * it. Stores the record and report for the popup. Shared by the "Fill page"
 * command and the e2e test hook, which pins the seed and clock.
 */
export async function fillPage(tabId: number, options: FillPageOptions = {}): Promise<FillReport> {
  const { fillAs, safePhones: pinnedSafePhones, ...generateOptions } = options;
  // Locale lookup and saving key on the top-level tab's origin, whichever frame holds the fields.
  const origin = originOf((await browser.tabs.get(tabId)).url);
  const { settings } = (await saveFillAsAndLoad(origin, fillAs)).personal;
  const requested = fillAs ?? requestedLocale(settings, origin);
  const safePhones = pinnedSafePhones ?? settings.safePhones;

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
  const decision = resolveLocale(requested, classified.fields);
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

/** Load the settings; a "Fill page as" fill first saves its locale for the tab's origin. */
async function saveFillAsAndLoad(
  origin: string | undefined,
  fillAs: Locale | undefined,
): Promise<StoredConfig> {
  const area = browser.storage.local;
  if (fillAs === undefined) return loadConfig(area, warnSettings);
  if (origin === undefined) {
    warnSettings(`No page origin to save ${fillAs.toUpperCase()} for; filling without saving`);
    return loadConfig(area, warnSettings);
  }
  return updateConfig(area, (config) => withSiteLocale(config, origin, fillAs), warnSettings);
}

function malformed(tabId: number): Error {
  return new Error(`Engine reply for tab ${String(tabId)} is malformed`);
}

export async function forgetTab(tabId: number): Promise<void> {
  await browser.storage.session.remove(tabSessionKey(tabId));
}
