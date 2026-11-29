import { browser } from 'wxt/browser';
import { TOP_FRAME_ID } from '../shared/frames';

export { TOP_FRAME_ID };

const ENGINE_FILE = '/engine.js';

/** Inject the engine into one frame (the top frame by default); it ignores a second injection. */
export async function injectEngine(tabId: number, frameId: number = TOP_FRAME_ID): Promise<void> {
  await browser.scripting.executeScript({
    target: { tabId, frameIds: [frameId] },
    files: [ENGINE_FILE],
  });
}

/**
 * Inject the engine into every frame of the tab it may reach, and return
 * those frames' ids, top frame first. Chrome silently skips a frame it lacks
 * host access to instead of failing the call.
 */
export async function injectEngineAllFrames(tabId: number): Promise<number[]> {
  const results = await browser.scripting.executeScript({
    target: { tabId, allFrames: true },
    files: [ENGINE_FILE],
  });
  const frameIds = new Set(results.map((result) => result.frameId));
  return [...frameIds].sort((a, b) => a - b);
}

export function malformed(tabId: number): Error {
  return new Error(`Engine reply for tab ${String(tabId)} is malformed`);
}
