import { browser } from 'wxt/browser';
import { flatpickrSetDateInPage, MAIN_WORLD_MARK } from '../engine/main-world';
import type { FlatpickrSetDateRequest } from '../shared/messages';

/**
 * Set a flatpickr date in the MAIN world of the frame whose engine asked:
 * the only MAIN-world call the extension makes. It needs the same host
 * access as the fill that is running in that frame. Resolves to `'set'`,
 * else why not.
 */
export async function flatpickrSetDate(
  tabId: number,
  frameId: number,
  { mark, iso }: FlatpickrSetDateRequest,
): Promise<string> {
  const [injection] = await browser.scripting.executeScript({
    target: { tabId, frameIds: [frameId] },
    world: 'MAIN',
    func: flatpickrSetDateInPage,
    args: [MAIN_WORLD_MARK, mark, iso],
  });
  const result: unknown = injection?.result;
  return typeof result === 'string' ? result : 'the MAIN-world call returned nothing';
}
