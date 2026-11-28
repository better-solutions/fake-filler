import type { FillReport } from '../shared/report';

/** What a test pins so a fill is reproducible. */
export interface TestFillOptions {
  seed: number;
  /** "Today" as epoch ms, for the birthdate and age. */
  now: number;
  /** The "Safe phone numbers" setting, until settings storage lands. */
  safePhones?: boolean;
}

/**
 * Handlers the e2e suite drives through `serviceWorker.evaluate`, because
 * Playwright cannot press extension shortcuts. Only installed in `--mode e2e`.
 */
export interface TestHook {
  fillPage: (tabId: number, options: TestFillOptions) => Promise<FillReport>;
}

declare global {
  var __fakeFillerTest: TestHook | undefined;
}

export function installTestHook(hook: TestHook): void {
  globalThis.__fakeFillerTest = hook;
}
