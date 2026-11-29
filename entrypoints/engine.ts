import { browser } from 'wxt/browser';
import { defineUnlistedScript } from 'wxt/utils/define-unlisted-script';
import { detectFields } from '../src/engine/detect';
import { classifyFrame, fillFrame } from '../src/engine/fill-frame';
import { showOutlines } from '../src/engine/overlay';
import { revealField } from '../src/engine/reveal';
import { RuleSet } from '../src/engine/rules';
import { resolveScope } from '../src/engine/scope';
import { isHTMLElement } from '../src/engine/dom';
import { mainWorldVia } from '../src/engine/main-world';
import { useShadowRoots } from '../src/engine/walk';
import {
  parseEngineRequest,
  parseFlatpickrSetDateResult,
  type ClassifyFrameResult,
  type FlatpickrSetDateRequest,
  type FillFrameRequest,
  type FillFrameResult,
  type RevealFieldResult,
} from '../src/shared/messages';

/** flatpickr's date is set by the SW in this frame's MAIN world; the engine only marks the input. */
const mainWorld = mainWorldVia(async (mark, iso) => {
  const request: FlatpickrSetDateRequest = { type: 'flatpickr-set-date', mark, iso };
  const reply = parseFlatpickrSetDateResult(await browser.runtime.sendMessage(request));
  return reply?.outcome ?? 'no reply from the extension';
});

/** Set on the frame's isolated world so re-injection on the next fill adds no second listener. */
const LOADED_FLAG = Symbol.for('fake-filler.engine');

/** Fill the request's scope, then outline every field it touched by outcome. */
async function fill(request: FillFrameRequest): Promise<FillFrameResult> {
  const { root, inScope, note } = resolveScope(document, request.scope ?? 'page');
  const rules = new RuleSet(request.rules ?? []);
  const fields = await fillFrame(root, {
    record: request.record,
    format: request.options,
    inScope,
    mainWorld,
    rules,
  });
  const byKey = new Map(detectFields(root).map((field) => [field.key, field.el]));
  showOutlines(
    document,
    fields.flatMap(({ key, outcome }) => {
      const el = byKey.get(key);
      return el === undefined ? [] : [{ el, outcome }];
    }),
  );
  const ruleErrors = [...rules.errors];
  return {
    url: location.href,
    fields,
    ...(note === undefined ? {} : { note }),
    ...(ruleErrors.length === 0 ? {} : { ruleErrors }),
  };
}

export default defineUnlistedScript(() => {
  if (Reflect.get(globalThis, LOADED_FLAG) === true) return;
  Reflect.set(globalThis, LOADED_FLAG, true);
  // The extension's getter opens closed shadow roots too.
  useShadowRoots((el) => (isHTMLElement(el) ? browser.dom.openOrClosedShadowRoot(el) : null));

  browser.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
    const request = parseEngineRequest(message);
    if (request === undefined) return false;
    if (request.type === 'classify-frame') {
      const { root, inScope } = resolveScope(document, request.scope ?? 'page');
      const rules = new RuleSet(request.rules ?? []);
      const result: ClassifyFrameResult = { fields: classifyFrame(root, inScope, rules) };
      sendResponse(result);
      return false;
    }
    if (request.type === 'reveal-field') {
      const result: RevealFieldResult = { found: revealField(document, request.key) };
      sendResponse(result);
      return false;
    }
    fill(request).then(
      (result) => {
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
