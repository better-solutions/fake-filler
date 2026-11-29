import { browser } from 'wxt/browser';
import { parseRevealFieldResult, type RevealFieldRequest } from '../shared/messages';
import { injectEngine, malformed, TOP_FRAME_ID } from './engine';

/**
 * Ask the tab to scroll to and flash the field a report row names. Called
 * from the popup's click, which carries the activeTab grant. False when the
 * field is gone. Kept apart from `fill-page` so the popup does not bundle
 * the generator.
 */
export async function requestReveal(tabId: number, key: string): Promise<boolean> {
  await injectEngine(tabId);
  const request: RevealFieldRequest = { type: 'reveal-field', key };
  const result = parseRevealFieldResult(
    await browser.tabs.sendMessage(tabId, request, { frameId: TOP_FRAME_ID }),
  );
  if (result === undefined) throw malformed(tabId);
  return result.found;
}
