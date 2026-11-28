import { browser } from 'wxt/browser';
import { defineUnlistedScript } from 'wxt/utils/define-unlisted-script';
import { fillFrame } from '../src/engine/fill-frame';
import { parseFillFrameRequest, type FillFrameResult } from '../src/shared/messages';

/** Set on the frame's isolated world so re-injection on the next fill adds no second listener. */
const LOADED_FLAG = Symbol.for('fake-filler.engine');

export default defineUnlistedScript(() => {
  if (Reflect.get(globalThis, LOADED_FLAG) === true) return;
  Reflect.set(globalThis, LOADED_FLAG, true);

  browser.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
    const request = parseFillFrameRequest(message);
    if (request === undefined) return false;
    fillFrame(document, { record: request.record }).then(
      (fields) => {
        const result: FillFrameResult = { url: location.href, fields };
        sendResponse(result);
      },
      // A null reply fails validation in the SW, which reports the error.
      () => {
        sendResponse(null);
      },
    );
    // Keep the channel open: the reply is sent once the async fill finishes.
    return true;
  });
});
