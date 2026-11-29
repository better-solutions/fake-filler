import { browser } from 'wxt/browser';

export const TOP_FRAME_ID = 0;
const ENGINE_FILE = '/engine.js';

/** Inject the engine into one frame (the top frame by default); it ignores a second injection. */
export async function injectEngine(tabId: number, frameId: number = TOP_FRAME_ID): Promise<void> {
  await browser.scripting.executeScript({
    target: { tabId, frameIds: [frameId] },
    files: [ENGINE_FILE],
  });
}

export function malformed(tabId: number): Error {
  return new Error(`Engine reply for tab ${String(tabId)} is malformed`);
}
