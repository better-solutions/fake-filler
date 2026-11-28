import type { FillReport } from '../shared/report';

/**
 * Handlers the e2e suite drives through `serviceWorker.evaluate`, because
 * Playwright cannot press extension shortcuts. Only installed in `--mode e2e`.
 */
export interface TestHook {
  fillPage: (tabId: number) => Promise<FillReport>;
}

declare global {
  var __fakeFillerTest: TestHook | undefined;
}

export function installTestHook(hook: TestHook): void {
  globalThis.__fakeFillerTest = hook;
}
