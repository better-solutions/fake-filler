import type { Worker } from '@playwright/test';
import type { FillReport } from '../../src/shared/report';
import { APP_ORIGIN, expect, test } from './extension';
import { PINNED, required, tabIdOf } from './helpers';

async function fillVia(serviceWorker: Worker, tabId: number): Promise<FillReport> {
  const report = await serviceWorker.evaluate(
    async ([id, options]) => {
      const hook = globalThis.__fakeFillerTest;
      if (hook === undefined) throw new Error('Test hook missing: build with --mode e2e');
      return hook.fillPage(id, options);
    },
    [tabId, PINNED] as const,
  );
  return required(report, 'a fill report');
}

test('settings changes reach the next fill and the open popup without a reload', async ({
  context,
  serviceWorker,
  extensionId,
}) => {
  const page = await context.newPage();
  const url = `${APP_ORIGIN}/en-signup.html`;
  await page.goto(url);
  const tabId = await tabIdOf(serviceWorker, url);

  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html?tabId=${String(tabId)}`);
  await expect(popup.getByTestId('site-locale-default')).toHaveText('EN (default)');

  const options = await context.newPage();
  await options.goto(`chrome-extension://${extensionId}/options.html`);
  await options.getByTestId('nav-settings').click();

  // Default locale: built-in EN, then the user's own JA, then reset.
  await expect(options.getByTestId('default-locale-source')).toHaveText('default');
  await options.getByTestId('default-locale').selectOption('ja');
  await expect(options.getByTestId('default-locale-source')).toHaveText('mine');
  await expect(popup.getByTestId('site-locale-default')).toHaveText('JA (default)');
  expect((await fillVia(serviceWorker, tabId)).locale.locale).toBe('ja');
  // Safe phone numbers (a JA fill: EN numbers are fictional already).
  await expect(options.getByTestId('safe-phones-source')).toHaveText('default');
  await options.getByTestId('setting-safe-phones').getByRole('switch').click();
  await expect(options.getByTestId('safe-phones-source')).toHaveText('mine');
  const safe = await fillVia(serviceWorker, tabId);
  expect(safe.fields.find((field) => field.key === 'phone')?.value).toMatch(/^090-0000-\d{4}$/);
  await options.getByTestId('safe-phones-reset').click();
  await expect(options.getByTestId('safe-phones-source')).toHaveText('default');

  await options.getByTestId('default-locale-reset').click();
  await expect(options.getByTestId('default-locale-source')).toHaveText('default');
  await expect(popup.getByTestId('site-locale-default')).toHaveText('EN (default)');

  // Per-site locales: add, change, remove.
  await expect(options.getByTestId('site-locale-row')).toHaveCount(0);
  await options.getByTestId('site-locale-add-origin').fill('not an origin!');
  await options.getByTestId('site-locale-add').click();
  await expect(options.getByText('Not an origin')).toBeVisible();
  await options.getByTestId('site-locale-add-origin').fill(APP_ORIGIN);
  await options.getByTestId('site-locale-add-locale').selectOption('ja');
  await options.getByTestId('site-locale-add').click();
  await expect(options.getByTestId('site-locale-origin')).toHaveText([APP_ORIGIN]);
  await expect(options.getByTestId('site-locale-row-source')).toHaveText('mine');
  await expect(popup.getByTestId('site-locale-reset')).toBeVisible();
  expect((await fillVia(serviceWorker, tabId)).locale.locale).toBe('ja');

  await options.getByTestId('site-locale-select').selectOption('en');
  await expect(
    popup.getByTestId('site-locale').getByRole('button', { name: 'EN' }),
  ).toHaveAttribute('aria-pressed', 'true');
  await options.getByTestId('site-locale-remove').click();
  await expect(options.getByTestId('site-locale-row')).toHaveCount(0);
  await expect(popup.getByTestId('site-locale-default')).toHaveText('EN (default)');
});

test('Granted origins lists runtime grants only, with an empty state', async ({
  context,
  extensionId,
}) => {
  const options = await context.newPage();
  await options.goto(`chrome-extension://${extensionId}/options.html`);
  await options.getByTestId('nav-origins').click();
  // The e2e build's app.localhost access is required by the manifest, so it can't be revoked.
  await expect(options.getByTestId('granted-empty')).toBeVisible();
  await expect(options.getByTestId('granted-row')).toHaveCount(0);
});
