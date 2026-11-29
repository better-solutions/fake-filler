import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import { clearBadge } from '../src/background/badge';
import { TOP_FRAME_ID } from '../src/background/engine';
import { createMenus, onCommand, onMenuClick } from '../src/background/entry-points';
import { forgetTab } from '../src/background/fill';
import type { FillPins } from '../src/background/fill';
import { installTestHook, type TestFillOptions } from '../src/background/test-hook';
import { COMMANDS } from '../src/shared/actions';

function logFailure(error: unknown): void {
  console.error('[fake-filler] fill failed', error);
}

function pinsOf({ seed, now, safePhones }: TestFillOptions): FillPins {
  return { seed, clock: () => new Date(now), safePhones };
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
