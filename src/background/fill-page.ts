import { browser } from 'wxt/browser';
import { generate, type GenerateOptions } from '../generate';
import { parseFillFrameResult, type FillFrameRequest } from '../shared/messages';
import type { FillReport } from '../shared/report';
import { tabSessionKey, type TabSession } from '../shared/session';

const TOP_FRAME_ID = 0;
const ENGINE_FILE = '/engine.js';

/**
 * Build one person record, fill the tab's top frame from it, and store the
 * record and report for the popup. Shared by the "Fill page" command and the
 * e2e test hook, which pins the seed and clock.
 */
export async function fillPage(tabId: number, options: GenerateOptions = {}): Promise<FillReport> {
  const record = generate(options);
  await browser.scripting.executeScript({
    target: { tabId, frameIds: [TOP_FRAME_ID] },
    files: [ENGINE_FILE],
  });

  const request: FillFrameRequest = { type: 'fill-frame', record };
  const reply: unknown = await browser.tabs.sendMessage(tabId, request, { frameId: TOP_FRAME_ID });
  const result = parseFillFrameResult(reply);
  if (result === undefined) throw new Error(`Engine reply for tab ${String(tabId)} is malformed`);

  const report: FillReport = {
    pageUrl: result.url,
    filledAt: Date.now(),
    seed: record.seed,
    fields: result.fields,
  };
  const session: TabSession = { record, report };
  await browser.storage.session.set({ [tabSessionKey(tabId)]: session });
  return report;
}

export async function forgetTab(tabId: number): Promise<void> {
  await browser.storage.session.remove(tabSessionKey(tabId));
}
