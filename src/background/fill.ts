import { browser } from 'wxt/browser';
import { generate, type GenerateOptions } from '../generate';
import { isRestrictedUrl, reusesRecord, type FillAction } from '../shared/actions';
import { resolveLocale, type Locale, type LocaleDecision } from '../shared/locale';
import type { PersonRecord } from '../shared/record';
import {
  parseClassifyFrameResult,
  parseFillFrameResult,
  type ClassifyFrameRequest,
  type FillFrameRequest,
} from '../shared/messages';
import type { FillReport } from '../shared/report';
import { injectEngine, malformed, TOP_FRAME_ID } from './engine';
import { parseTabSession, tabSessionKey, type TabSession } from '../shared/session';
import { showFillBadge, showRestrictedBadge } from './badge';
import {
  loadConfig,
  originOf,
  requestedLocale,
  updateConfig,
  withSiteLocale,
  warnSettings,
  type StoredConfig,
} from '../shared/settings';

/**
 * What a caller may pin besides the action: the seed and clock of a new
 * person record, and the "Safe phone numbers" setting (the e2e hook pins them).
 */
export type FillPins = Omit<GenerateOptions, 'locale'> & {
  safePhones?: boolean | undefined;
};

/**
 * One fill, in pipeline order: classify the scope's fields → resolve the
 * locale (a JA-only field forces JA) → build one person record, or reuse
 * the tab's for a field or same-person fill → fill from it. Stores the
 * record and report for the popup and shows the result on the badge.
 * `undefined` when the tab shows a page no extension may fill.
 */
export async function runFill(
  tabId: number,
  action: FillAction,
  pins: FillPins = {},
): Promise<FillReport | undefined> {
  const { safePhones: pinnedSafePhones, ...generateOptions } = pins;
  const { scope, fillAs } = action;
  const frameId = action.frameId ?? TOP_FRAME_ID;
  const { url } = await browser.tabs.get(tabId);
  // No URL means no access yet; injection says why. A known restricted URL never gets that far.
  if (url !== undefined && isRestrictedUrl(url)) {
    await showRestrictedBadge(tabId);
    return undefined;
  }
  // Locale lookup and saving key on the top-level tab's origin, whichever frame holds the fields.
  const origin = originOf(url);
  const { settings } = (await saveFillAsAndLoad(origin, fillAs)).personal;
  const requested = fillAs ?? requestedLocale(settings, origin);
  const safePhones = pinnedSafePhones ?? settings.safePhones;

  // Page fills reach the top frame only until frames land (ticket 10).
  await injectEngine(tabId, frameId);

  const stored = reusesRecord(action) ? await loadSession(tabId) : undefined;
  let record: PersonRecord;
  let decision: LocaleDecision;
  if (stored === undefined) {
    const classifyRequest: ClassifyFrameRequest = { type: 'classify-frame', scope };
    const classified = parseClassifyFrameResult(
      await browser.tabs.sendMessage(tabId, classifyRequest, { frameId }),
    );
    if (classified === undefined) throw malformed(tabId);
    decision = resolveLocale(requested, classified.fields);
    record = generate({ ...generateOptions, locale: decision.locale });
  } else {
    // The same person keeps their locale, whatever the site asks for now.
    record = stored.record;
    decision = { locale: record.locale };
  }

  const request: FillFrameRequest = {
    type: 'fill-frame',
    record,
    scope,
    ...(safePhones === undefined ? {} : { options: { safePhones } }),
  };
  const result = parseFillFrameResult(await browser.tabs.sendMessage(tabId, request, { frameId }));
  if (result === undefined) throw malformed(tabId);

  const report: FillReport = {
    pageUrl: result.url,
    filledAt: Date.now(),
    seed: record.seed,
    locale: decision,
    scope,
    ...(result.note === undefined ? {} : { note: result.note }),
    fields: result.fields,
  };
  const session: TabSession = { record, report };
  await browser.storage.session.set({ [tabSessionKey(tabId)]: session });
  await showFillBadge(tabId, report.fields);
  return report;
}

async function loadSession(tabId: number): Promise<TabSession | undefined> {
  const key = tabSessionKey(tabId);
  return parseTabSession((await browser.storage.session.get(key))[key]);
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

export async function forgetTab(tabId: number): Promise<void> {
  await browser.storage.session.remove(tabSessionKey(tabId));
}
