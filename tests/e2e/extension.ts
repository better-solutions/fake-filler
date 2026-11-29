import { test as base, chromium, type BrowserContext, type Worker } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { FIXTURE_PORT } from '../../fixtures/vite.config';

/** Where `wxt build --mode <mode>` puts the unpacked extension. */
function buildPath(mode: string): string {
  return fileURLToPath(new URL(`../../.output/chrome-mv3-${mode}`, import.meta.url));
}

export const APP_ORIGIN = `http://app.localhost:${String(FIXTURE_PORT)}`;

interface ExtensionFixtures {
  context: BrowserContext;
  serviceWorker: Worker;
  extensionId: string;
}

/**
 * Playwright's `test`, with a persistent context that loads one unpacked
 * build: `e2e` (test hook, host permission for app.localhost) by default.
 */
export function extensionTest(mode: string, { headless = true }: { headless?: boolean } = {}) {
  const path = buildPath(mode);
  return base.extend<ExtensionFixtures>({
    // Playwright requires an object pattern for the fixtures argument.
    // eslint-disable-next-line no-empty-pattern
    context: async ({}, use) => {
      const context = await chromium.launchPersistentContext('', {
        channel: 'chromium',
        headless,
        args: [`--disable-extensions-except=${path}`, `--load-extension=${path}`],
      });
      await use(context);
      await context.close();
    },
    serviceWorker: async ({ context }, use) => {
      const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
      await use(worker);
    },
    extensionId: async ({ serviceWorker }, use) => {
      await use(new URL(serviceWorker.url()).host);
    },
  });
}

export const test = extensionTest('e2e');

export { expect } from '@playwright/test';
