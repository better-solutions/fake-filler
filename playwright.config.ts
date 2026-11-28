import { defineConfig } from '@playwright/test';
import { FIXTURE_PORT } from './fixtures/vite.config';

export default defineConfig({
  testDir: 'tests/e2e',
  // One snapshot per test, shared by every platform: fill reports carry no platform detail.
  snapshotPathTemplate: '{testDir}/__snapshots__/{testFilePath}/{arg}{ext}',
  fullyParallel: false,
  workers: 1,
  forbidOnly: true,
  reporter: 'list',
  use: { trace: 'retain-on-failure' },
  webServer: {
    command: 'pnpm fixtures',
    url: `http://localhost:${String(FIXTURE_PORT)}/index.html`,
    reuseExistingServer: true,
    stdout: 'ignore',
  },
});
