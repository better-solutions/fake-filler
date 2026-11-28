import type { Page, Worker } from '@playwright/test';
import { APP_ORIGIN, expect, test } from './extension';

async function tabIdOf(serviceWorker: Worker, url: string): Promise<number> {
  const tabId = await serviceWorker.evaluate(async (pageUrl) => {
    const tabs = await chrome.tabs.query({ url: pageUrl });
    return tabs[0]?.id;
  }, url);
  if (tabId === undefined) throw new Error(`No tab found for ${url}`);
  return tabId;
}

async function readState(page: Page): Promise<unknown> {
  return JSON.parse((await page.locator('#state').textContent()) ?? 'null');
}

test('"Fill page" fills the plain form and the popup shows the report', async ({
  context,
  serviceWorker,
  extensionId,
}) => {
  const page = await context.newPage();
  const url = `${APP_ORIGIN}/plain-form.html`;
  await page.goto(url);
  const tabId = await tabIdOf(serviceWorker, url);

  const report = await serviceWorker.evaluate(async (id) => {
    const hook = globalThis.__fakeFillerTest;
    if (hook === undefined) throw new Error('Test hook missing: build with --mode e2e');
    return hook.fillPage(id);
  }, tabId);

  expect(report.pageUrl).toBe(url);
  expect(report.fields).toEqual([
    {
      key: 'firstName',
      label: 'First name',
      value: 'Lorem ipsum',
      outcome: 'filled',
      driver: 'text',
    },
    {
      key: 'lastName',
      label: 'Last name',
      value: 'Lorem ipsum',
      outcome: 'filled',
      driver: 'text',
    },
    { key: 'company', label: 'Company', value: 'Lorem ipsum', outcome: 'filled', driver: 'text' },
    { key: 'agree', label: 'Agree', value: 'true', outcome: 'filled', driver: 'checkbox' },
  ]);
  await expect(page.locator('#firstName')).toHaveValue('Lorem ipsum');
  await expect(page.locator('#agree')).toBeChecked();
  expect(await readState(page)).toEqual({
    firstName: 'Lorem ipsum',
    lastName: 'Lorem ipsum',
    company: 'Lorem ipsum',
    submits: 0,
  });

  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html?tabId=${String(tabId)}`);
  await expect(popup.getByTestId('report-page')).toHaveText('/plain-form.html');
  await expect(popup.getByTestId('report-field')).toHaveText([
    /First name\s*filled/,
    /Last name\s*filled/,
    /Company\s*filled/,
    /Agree\s*filled/,
  ]);
});

test('popup says there is no fill yet for an untouched tab', async ({ context, extensionId }) => {
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html?tabId=999999`);
  await expect(popup.getByTestId('empty-report')).toBeVisible();
});
