import { browser } from 'wxt/browser';
import { generate, type GenerateOptions } from '../generate';
import { isRestrictedUrl, reusesRecord, type FillAction } from '../shared/actions';
import { resolveLocale, type Locale, type LocaleDecision } from '../shared/locale';
import { applyOverrides, type AppliedOverride, type ShadowedOverride } from '../shared/overrides';
import type { PersonRecord } from '../shared/record';
import { unmatchedSiteRules } from '../shared/rules';
import { mergeFrameFields, unreachableOrigins } from '../shared/frames';
import {
  parseClassifyFrameResult,
  parseFillFrameResult,
  type ClassifyFrameRequest,
  type ClassifyFrameResult,
  type FillFrameRequest,
  type FillFrameResult,
} from '../shared/messages';
import type { FillReport } from '../shared/report';
import { injectEngine, injectEngineAllFrames, malformed, TOP_FRAME_ID } from './engine';
import { parseTabSession, tabSessionKey, type TabSession } from '../shared/session';
import { showFillBadge, showRestrictedBadge } from './badge';
import {
  effectiveOverrides,
  effectiveRules,
  effectiveSettings,
  layerOfRule,
  teamConfigRef,
  type Layer,
} from '../shared/team';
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
 * `locale` asks for a locale for this fill only, without saving it for the site
 * (re-fill from seed); a JA-only field still forces JA.
 */
export type FillPins = Omit<GenerateOptions, 'locale'> & {
  safePhones?: boolean | undefined;
  locale?: Locale | undefined;
};

/**
 * One fill, in pipeline order: inject the engine (into every reachable
 * frame for a page fill) → classify the scope's fields in each frame →
 * resolve the locale (a JA-only field in any frame forces JA) → build one
 * person record, or reuse the tab's for a field or same-person fill → fill
 * every frame from it → merge the frames' reports, listing the origins of
 * frames it could not reach. Stores the
 * record and report for the popup and shows the result on the badge.
 * `undefined` when the tab shows a page no extension may fill.
 */
export async function runFill(
  tabId: number,
  action: FillAction,
  pins: FillPins = {},
): Promise<FillReport | undefined> {
  const { safePhones: pinnedSafePhones, locale: pinnedLocale, ...generateOptions } = pins;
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
  const config = await saveFillAsAndLoad(origin, fillAs);
  const settings = effectiveSettings(config);
  // Site rules for this tab's origin run before the global ones, personal before team within
  // each; other sites' rules and team items the user turned off not at all.
  const rules = effectiveRules(config, origin);
  // Layers are named in the report only when a team config is in play.
  const overrides =
    config.team === null
      ? // eslint-disable-next-line @typescript-eslint/no-unused-vars
        effectiveOverrides(config, origin).map(({ layer: _layer, ...override }) => override)
      : effectiveOverrides(config, origin);
  const layered = <T extends { id: string }>(ref: T): T & { layer?: Layer } => {
    const layer = config.team === null ? undefined : layerOfRule(config, ref.id);
    return layer === undefined ? ref : { ...ref, layer };
  };
  const requested = fillAs ?? pinnedLocale ?? requestedLocale(settings, origin);
  const safePhones = pinnedSafePhones ?? settings.safePhones;

  // A page fill reaches every frame it may; form and field fills stay in the clicked frame.
  const everyFrame = scope === 'page';
  const injected = everyFrame
    ? await injectEngineAllFrames(tabId)
    : await injectOne(tabId, frameId);

  const stored = reusesRecord(action) ? await loadSession(tabId) : undefined;
  let record: PersonRecord;
  let decision: LocaleDecision;
  let applied: readonly AppliedOverride[];
  let shadowed: readonly ShadowedOverride[];
  let invalid: readonly AppliedOverride[];
  let frames: readonly number[] = injected;
  if (stored === undefined) {
    const classified = await classifyFrames(tabId, injected, {
      type: 'classify-frame',
      scope,
      rules,
    });
    frames = classified.map(({ frameId: id }) => id);
    decision = resolveLocale(
      requested,
      classified.flatMap(({ fields }) => fields),
    );
    const today = (generateOptions.clock ?? (() => new Date()))();
    const built = generate({ ...generateOptions, clock: () => today, locale: decision.locale });
    // Overrides become the record's own values, so every frame and later same-person fill agrees.
    ({ record, applied, shadowed, invalid } = applyOverrides(built, overrides, today));
  } else {
    // The same person keeps their locale and overridden values, whatever the site asks for now.
    record = stored.record;
    decision = { locale: record.locale };
    applied = stored.report.overrides ?? [];
    // Lists of the stored person's overrides: they describe the values this record holds,
    // even if the overrides were edited since.
    shadowed = stored.report.shadowedOverrides ?? [];
    invalid = stored.report.invalidOverrides ?? [];
  }

  const request: FillFrameRequest = {
    type: 'fill-frame',
    record,
    scope,
    rules,
    ...(safePhones === undefined ? {} : { options: { safePhones } }),
  };
  const filled = await fillFrames(tabId, frames, request);
  const main = filled[0];
  if (main === undefined) throw malformed(tabId);
  const unreachable = everyFrame ? await unreachableOf(tabId, injected) : [];
  const ruleErrors = [...new Set(filled.flatMap((frame) => frame.ruleErrors ?? []))];
  const fields = mergeFrameFields(filled).map((field) =>
    field.rule === undefined ? field : { ...field, rule: layered(field.rule) },
  );
  // Only a page fill saw every field a site rule could have matched.
  const unmatched = scope === 'page' ? unmatchedSiteRules(rules, origin, fields).map(layered) : [];

  const report: FillReport = {
    pageUrl: main.url,
    filledAt: Date.now(),
    seed: record.seed,
    locale: decision,
    scope,
    ...(main.note === undefined ? {} : { note: main.note }),
    fields,
    ...(applied.length === 0 ? {} : { overrides: [...applied] }),
    ...(shadowed.length === 0 ? {} : { shadowedOverrides: [...shadowed] }),
    ...(invalid.length === 0 ? {} : { invalidOverrides: [...invalid] }),
    ...(unmatched.length === 0 ? {} : { unmatchedSiteRules: unmatched }),
    ...(ruleErrors.length === 0 ? {} : { ruleErrors }),
    ...(unreachable.length === 0 ? {} : { unreachable }),
    teamConfig: teamConfigRef(config.team),
  };
  const session: TabSession = { record, report };
  await browser.storage.session.set({ [tabSessionKey(tabId)]: session });
  await showFillBadge(tabId, report.fields);
  return report;
}

async function injectOne(tabId: number, frameId: number): Promise<number[]> {
  await injectEngine(tabId, frameId);
  return [frameId];
}

/**
 * Ask each frame which fields the fill would touch. A child frame that no
 * longer answers (it navigated or went away) is dropped from the fill; the
 * first frame must answer.
 */
async function classifyFrames(
  tabId: number,
  frameIds: readonly number[],
  request: ClassifyFrameRequest,
): Promise<(ClassifyFrameResult & { frameId: number })[]> {
  const replies = await Promise.all(
    frameIds.map(async (frameId, index) => {
      const ask = browser.tabs.sendMessage(tabId, request, { frameId });
      const reply = parseClassifyFrameResult(index === 0 ? await ask : await ask.catch(noReply));
      if (reply === undefined && index === 0) throw malformed(tabId);
      return reply === undefined ? [] : [{ ...reply, frameId }];
    }),
  );
  return replies.flat();
}

/** Fill frame by frame, so only one frame moves focus at a time; the first frame must answer. */
async function fillFrames(
  tabId: number,
  frameIds: readonly number[],
  request: FillFrameRequest,
): Promise<(FillFrameResult & { frameId: number })[]> {
  const results: (FillFrameResult & { frameId: number })[] = [];
  for (const [index, frameId] of frameIds.entries()) {
    const ask = browser.tabs.sendMessage(tabId, request, { frameId });
    const result = parseFillFrameResult(index === 0 ? await ask : await ask.catch(noReply));
    if (result === undefined && index === 0) throw malformed(tabId);
    if (result !== undefined) results.push({ ...result, frameId });
  }
  return results;
}

function noReply(): undefined {
  return undefined;
}

/** Origins of the tab's frames the engine was not injected into. */
async function unreachableOf(tabId: number, injected: readonly number[]): Promise<string[]> {
  const frames = (await browser.webNavigation.getAllFrames({ tabId })) ?? [];
  return unreachableOrigins(frames, injected);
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
