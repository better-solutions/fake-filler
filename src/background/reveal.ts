import { browser } from 'wxt/browser';
import { parseRevealFieldResult, type RevealFieldRequest } from '../shared/messages';
import { injectEngine, malformed, TOP_FRAME_ID } from './engine';

/**
 * Ask the field's frame to scroll to and flash the field a report row names. Called
 * from the popup's click, which carries the activeTab grant. False when the
 * field is gone. Kept apart from `fill-page` so the popup does not bundle
 * the generator.
 */
export async function requestReveal(
  tabId: number,
  key: string,
  frameId: number = TOP_FRAME_ID,
): Promise<boolean> {
  await injectEngine(tabId, frameId);
  const request: RevealFieldRequest = { type: 'reveal-field', key };
  const result = parseRevealFieldResult(
    await browser.tabs.sendMessage(tabId, request, { frameId }),
  );
  if (result === undefined) throw malformed(tabId);
  return result.found;
}
