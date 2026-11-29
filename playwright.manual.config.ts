import { defineConfig } from '@playwright/test';
import baseConfig from './playwright.config';

/**
 * `pnpm e2e:manual`: the checks a human must take part in, because Playwright
 * can neither press extension shortcuts nor answer Chrome's permission
 * prompt. Runs headed on the `manual` build (no host permissions). Run before
 * each release.
 */
export default defineConfig({
  ...baseConfig,
  testDir: 'tests/manual',
  // Waiting on a human.
  timeout: 10 * 60_000,
  expect: { timeout: 10_000 },
});
