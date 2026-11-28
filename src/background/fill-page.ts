import { browser } from 'wxt/browser';
import { parseFillFrameResult, type FillFrameRequest } from '../shared/messages';
import type { FillReport } from '../shared/report';
import { tabSessionKey, type TabSession } from '../shared/session';

/** Walking skeleton: every field gets this until the person record lands. */
const PLACEHOLDER_VALUE = 'Lorem ipsum';
const TOP_FRAME_ID = 0;
const ENGINE_FILE = '/engine.js';

/**
 * Fill the tab's top frame and store the report for the popup.
 * Shared by the "Fill page" command and the e2e test hook.
 */
export async function fillPage(tabId: number): Promise<FillReport> {
  await browser.scripting.executeScript({
    target: { tabId, frameIds: [TOP_FRAME_ID] },
    files: [ENGINE_FILE],
  });

  const request: FillFrameRequest = { type: 'fill-frame', value: PLACEHOLDER_VALUE };
  const reply: unknown = await browser.tabs.sendMessage(tabId, request, { frameId: TOP_FRAME_ID });
  const result = parseFillFrameResult(reply);
  if (result === undefined) throw new Error(`Engine reply for tab ${String(tabId)} is malformed`);

  const report: FillReport = { pageUrl: result.url, filledAt: Date.now(), fields: result.fields };
  const session: TabSession = { report };
  await browser.storage.session.set({ [tabSessionKey(tabId)]: session });
  return report;
}

export async function forgetTab(tabId: number): Promise<void> {
  await browser.storage.session.remove(tabSessionKey(tabId));
}
