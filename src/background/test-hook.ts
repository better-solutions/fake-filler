import type { Locale } from '../shared/locale';
import type { FillReport } from '../shared/report';

/** What a test pins so a fill is reproducible. */
export interface TestFillOptions {
  seed: number;
  /** "Today" as epoch ms, for the birthdate and age. */
  now: number;
  /** Overrides the stored "Safe phone numbers" setting. */
  safePhones?: boolean;
  /** A "Fill page as" fill: saves this locale for the tab's origin first. */
  fillAs?: Locale;
}

/** The part of `contextMenus.OnClickData` the handler reads. */
export interface TestMenuClick {
  menuItemId: string;
  frameId: number;
}

/**
 * Handlers the e2e suite drives through `serviceWorker.evaluate`, because
 * Playwright cannot press extension shortcuts or click context menus. Each
 * goes through the same handler as the real event. Only installed in
 * `--mode e2e`. `undefined` means the fill did not run (restricted page,
 * unknown command or item).
 */
export interface TestHook {
  fillPage: (tabId: number, options: TestFillOptions) => Promise<FillReport | undefined>;
  command: (
    command: string,
    tabId: number,
    options: TestFillOptions,
  ) => Promise<FillReport | undefined>;
  menuClick: (
    click: TestMenuClick,
    tabId: number,
    options: TestFillOptions,
  ) => Promise<FillReport | undefined>;
}

declare global {
  var __fakeFillerTest: TestHook | undefined;
}

export function installTestHook(hook: TestHook): void {
  globalThis.__fakeFillerTest = hook;
}
