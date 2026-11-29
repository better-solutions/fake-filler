import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import { clearBadge } from '../src/background/badge';
import { TOP_FRAME_ID } from '../src/background/engine';
import { createMenus, onCommand, onMenuClick } from '../src/background/entry-points';
import { forgetTab, runFill } from '../src/background/fill';
import { flatpickrSetDate } from '../src/background/main-world';
import type { FillPins } from '../src/background/fill';
import { installTestHook, type TestFillOptions } from '../src/background/test-hook';
import { COMMANDS } from '../src/shared/actions';
import {
  parseFillFromSeedRequest,
  parseFlatpickrSetDateRequest,
  parseRefillRequest,
  type FlatpickrSetDateResult,
  type RefillResult,
} from '../src/shared/messages';
import { parseTabSession, tabSessionKey } from '../src/shared/session';

function logFailure(error: unknown): void {
  console.error('[fake-filler] fill failed', error);
}

function pinsOf({ seed, now, safePhones }: TestFillOptions): FillPins {
  return { seed, clock: () => new Date(now), safePhones };
}

/** Settle a popup or options page request with whether its fill ran. */
function replyWhenSettled(
  fill: Promise<unknown>,
  sendResponse: (reply: RefillResult) => void,
): void {
  fill.then(
    () => {
      sendResponse({ ok: true });
    },
    (error: unknown) => {
      logFailure(error);
      sendResponse({ ok: false, error: error instanceof Error ? error.message : String(error) });
    },
  );
}

export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(() => {
    createMenus().catch((error: unknown) => {
      console.error('[fake-filler] context menu setup failed', error);
    });
  });

  browser.commands.onCommand.addListener((command, tab) => {
    if (tab?.id === undefined) return;
    onCommand(command, tab.id).catch(logFailure);
  });

  browser.contextMenus.onClicked.addListener((info, tab) => {
    if (tab?.id === undefined) return;
    onMenuClick(info, tab.id).catch(logFailure);
  });

  // The badge describes the page it filled; a new page starts blank.
  browser.webNavigation.onCommitted.addListener(({ tabId, frameId }) => {
    if (frameId !== TOP_FRAME_ID) return;
    clearBadge(tabId).catch(() => {
      // The tab may already be gone.
    });
  });

  // "Re-fill" in the popup, after a grant: the same person, now in every frame it may reach.
  browser.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
    const request = parseRefillRequest(message);
    if (request === undefined) return false;
    const key = tabSessionKey(request.tabId);
    const fill = browser.storage.session.get(key).then((stored) => {
      // Re-fill promises the same person; never quietly make a new one.
      if (parseTabSession(stored[key]) === undefined) {
        throw new Error('No person to re-fill with: fill the page first');
      }
      return onCommand(COMMANDS.fillPageSamePerson, request.tabId);
    });
    replyWhenSettled(fill, sendResponse);
    // Keep the channel open until the fill finishes.
    return true;
  });

  // "Re-fill from seed" on the options page's Tools page: a new page fill whose person is
  // rebuilt from the seed, under the user's current rules and overrides.
  browser.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
    const request = parseFillFromSeedRequest(message);
    if (request === undefined) return false;
    const fill = runFill(
      request.tabId,
      { scope: 'page' },
      { seed: request.seed, locale: request.locale },
    ).then((report) => {
      if (report === undefined) throw new Error('This tab shows a page no extension may fill');
    });
    replyWhenSettled(fill, sendResponse);
    // Keep the channel open until the fill finishes.
    return true;
  });

  // An engine mid-fill asks for flatpickr's date to be set in its frame's MAIN world.
  browser.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
    const request = parseFlatpickrSetDateRequest(message);
    const tabId = sender.tab?.id;
    if (request === undefined || tabId === undefined) return false;
    void flatpickrSetDate(tabId, sender.frameId ?? TOP_FRAME_ID, request)
      .catch((error: unknown) => `MAIN-world call failed: ${String(error)}`)
      .then((outcome) => {
        const reply: FlatpickrSetDateResult = { outcome };
        sendResponse(reply);
      });
    // Keep the channel open until the MAIN-world call returns.
    return true;
  });

  browser.tabs.onRemoved.addListener((tabId) => {
    void forgetTab(tabId);
  });

  // Statically false outside `wxt build --mode e2e`, so the hook is tree-shaken away.
  if (import.meta.env.MODE === 'e2e') {
    installTestHook({
      fillPage: (tabId, options) =>
        onCommand(
          options.fillAs === 'ja'
            ? COMMANDS.fillPageAsJa
            : options.fillAs === 'en'
              ? COMMANDS.fillPageAsEn
              : COMMANDS.fillPage,
          tabId,
          pinsOf(options),
        ),
      command: (command, tabId, options) => onCommand(command, tabId, pinsOf(options)),
      menuClick: (click, tabId, options) => onMenuClick(click, tabId, pinsOf(options)),
    });
  }
});
