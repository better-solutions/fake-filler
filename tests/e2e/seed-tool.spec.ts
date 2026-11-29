import type { Worker } from '@playwright/test';
import type { FillReport } from '../../src/shared/report';
import { parseTabSession } from '../../src/shared/session';
import { APP_ORIGIN, expect, test } from './extension';
import { required } from './helpers';
import { FIXTURE_PORT } from '../../fixtures/vite.config';

const SEED = 314159;

async function tabIdsOf(serviceWorker: Worker, url: string): Promise<number[]> {
  return serviceWorker.evaluate(async (pageUrl) => {
    const tabs = await chrome.tabs.query({ url: pageUrl });
    return tabs.flatMap(({ id }) => (id === undefined ? [] : [id]));
  }, url);
}

async function storedReport(serviceWorker: Worker, tabId: number): Promise<FillReport | undefined> {
  const stored = await serviceWorker.evaluate(async (id) => {
    const key = `tab:${String(id)}`;
    return (await chrome.storage.session.get(key))[key];
  }, tabId);
  return parseTabSession(stored)?.report;
}

const valuesOf = (report: FillReport): (readonly [string, string | undefined])[] =>
  report.fields.map((field) => [field.key, field.value] as const);

test('a seed from one fill reproduces the same values on a fresh tab', async ({
  context,
  serviceWorker,
  extensionId,
}) => {
  const url = `${APP_ORIGIN}/en-signup.html`;
  const first = await context.newPage();
  await first.goto(url);
  const [firstId] = await tabIdsOf(serviceWorker, url);
  // "Today" is the real clock: the Tools page fill cannot pin it.
  const original = required(
    await serviceWorker.evaluate(
      async ([id, options]) => {
        const hook = globalThis.__fakeFillerTest;
        if (hook === undefined) throw new Error('Test hook missing: build with --mode e2e');
        return hook.fillPage(id, options);
      },
      [required(firstId, 'the first tab'), { seed: SEED, now: Date.now() }] as const,
    ),
    'the original fill report',
  );
  expect(original.seed).toBe(SEED);

  const fresh = await context.newPage();
  await fresh.goto(url);
  const freshId = required(
    (await tabIdsOf(serviceWorker, url)).find((id) => id !== firstId),
    'the fresh tab',
  );
  // Not granted: listed, but cannot be picked.
  const other = await context.newPage();
  await other.goto(`http://other.localhost:${String(FIXTURE_PORT)}/en-signup.html`);

  const options = await context.newPage();
  await options.goto(`chrome-extension://${extensionId}/options.html`);
  await options.getByTestId('nav-tools').click();

  await options.getByTestId('seed-input').fill('not a seed');
  await expect(options.getByTestId('seed-error')).toBeVisible();
  await expect(options.getByTestId('seed-fill')).toBeDisabled();

  await options.getByTestId('seed-input').fill(`  ${String(SEED)} `);
  // Only the two app.localhost tabs are granted; other.localhost and the rest are disabled.
  const tabOptions = options.getByTestId('seed-tab-option');
  await expect(tabOptions.and(options.locator(':enabled'))).toHaveCount(2);
  await expect(tabOptions.filter({ hasText: 'no access' }).first()).toBeDisabled();
  await expect(options.getByTestId('seed-tab-hint')).toBeVisible();

  await options.getByTestId('seed-locale').getByRole('button', { name: 'EN' }).click();
  await options.getByTestId('seed-tab').selectOption(String(freshId));
  await options.getByTestId('seed-fill').click();
  await expect(options.getByTestId('seed-notice')).toContainText('Filled');

  const refilled = required(await storedReport(serviceWorker, freshId), 'the re-filled report');
  expect(refilled.seed).toBe(SEED);
  expect(refilled.locale.locale).toBe('en');
  expect(valuesOf(refilled)).toEqual(valuesOf(original));
  expect(valuesOf(refilled).some(([, value]) => value !== undefined && value !== '')).toBe(true);
});
