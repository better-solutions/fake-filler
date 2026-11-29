import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import { fillPage, forgetTab } from '../src/background/fill-page';
import { installTestHook } from '../src/background/test-hook';
import { FILL_PAGE_COMMAND } from '../src/background/commands';

export default defineBackground(() => {
  browser.commands.onCommand.addListener((command, tab) => {
    if (command !== FILL_PAGE_COMMAND || tab?.id === undefined) return;
    fillPage(tab.id).catch((error: unknown) => {
      console.error('[fake-filler] fill failed', error);
    });
  });

  browser.tabs.onRemoved.addListener((tabId) => {
    void forgetTab(tabId);
  });

  // Statically false outside `wxt build --mode e2e`, so the hook is tree-shaken away.
  if (import.meta.env.MODE === 'e2e') {
    installTestHook({
      fillPage: (tabId, { seed, now, safePhones, fillAs }) =>
        fillPage(tabId, { seed, clock: () => new Date(now), safePhones, fillAs }),
    });
  }
});
