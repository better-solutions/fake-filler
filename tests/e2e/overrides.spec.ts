import { COMMANDS } from '../../src/shared/actions';
import { APP_ORIGIN, expect, test } from './extension';
import { PINNED, required, runCommand, storedRecord, tabIdOf } from './helpers';

const URL_FRAMES = `${APP_ORIGIN}/frames.html`;

test('record overrides reach every frame and the same-person fill, and the report lists them', async ({
  context,
  serviceWorker,
  extensionId,
}) => {
  const options = await context.newPage();
  await options.goto(`chrome-extension://${extensionId}/options.html`);
  await options.getByTestId('tab-overrides').click();

  // An email override must render to a valid email.
  await options.getByTestId('new-override').click();
  await options.getByTestId('override-template').fill('me+{seed}');
  await options.getByTestId('override-save').click();
  await expect(options.getByTestId('override-error')).toContainText('not a valid email');

  await options.getByTestId('override-name').fill('QA catch-all');
  await options.getByTestId('override-template').fill('me+{seed}@company.com');
  await expect(options.getByTestId('override-sample-en')).toHaveText(
    /^me\+[0-9a-z]+@company\.com$/,
  );
  await options.getByTestId('override-save').click();

  await options.getByTestId('new-override').click();
  await options.getByTestId('override-key').selectOption('company');
  await options.getByTestId('override-template').fill('QA Corp {digits:2}');
  await options.getByTestId('override-save').click();

  // A second email override, shadowed by the first.
  await options.getByTestId('new-override').click();
  await options.getByTestId('override-name').fill('Later email');
  await options.getByTestId('override-template').fill('later@company.com');
  await options.getByTestId('override-save').click();
  await expect(options.getByTestId('override-row-name')).toHaveText([
    'QA catch-all',
    'company = QA Corp {digits:2}',
    'Later email',
  ]);
  await expect(options.getByTestId('override-shadowed')).toHaveText(/shadowed by “QA catch-all”/);

  const page = await context.newPage();
  await page.goto(URL_FRAMES);
  await expect(page.frameLocator('#same').locator('#company')).toBeAttached();
  const tabId = await tabIdOf(serviceWorker, URL_FRAMES);

  const email = `me+${PINNED.seed.toString(36)}@company.com`;
  const report = required(await runCommand(serviceWorker, COMMANDS.fillPage, tabId), 'a report');
  const record = await storedRecord(serviceWorker, tabId);
  expect(record.email).toBe(email);
  expect(record.company.name).toMatch(/^QA Corp \d{2}$/);
  // The email field is in a closed shadow root; its host mirrors the value.
  await expect(page.locator('#closed-host')).toHaveAttribute('data-value', email);
  await expect(page.frameLocator('#same').locator('#company')).toHaveValue(record.company.name);
  expect(report.overrides?.map(({ key, name }) => [key, name])).toEqual([
    ['email', 'QA catch-all'],
    ['company', 'company = QA Corp {digits:2}'],
  ]);
  expect(report.shadowedOverrides).toMatchObject([{ key: 'email', name: 'Later email' }]);

  // The same person keeps the overridden values, in every frame.
  await page.frameLocator('#same').locator('#company').fill('edited');
  const again = required(
    await runCommand(serviceWorker, COMMANDS.fillPageSamePerson, tabId),
    'a report',
  );
  await expect(page.locator('#closed-host')).toHaveAttribute('data-value', email);
  await expect(page.frameLocator('#same').locator('#company')).toHaveValue(record.company.name);
  expect(again.overrides).toEqual(report.overrides);

  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html?tabId=${String(tabId)}`);
  await expect(popup.getByTestId('report-override')).toHaveText([
    'email ← override “QA catch-all”',
    'company ← override “company = QA Corp {digits:2}”',
  ]);
  await expect(popup.getByTestId('report-shadowed')).toHaveText(
    'email override “Later email” shadowed by “QA catch-all”',
  );
});

test('a pasted email override fills the email and its confirm field', async ({
  context,
  serviceWorker,
  extensionId,
}) => {
  const options = await context.newPage();
  await options.goto(`chrome-extension://${extensionId}/options.html`);
  await options.getByTestId('tab-overrides').click();
  await options.getByTestId('paste-rule').click();
  await options.getByTestId('paste-rule-text').fill(
    JSON.stringify({
      id: 'qa',
      name: 'QA catch-all',
      enabled: true,
      key: 'email',
      template: '{given}.{family}@qa.company.jp',
    }),
  );
  await options.getByTestId('paste-rule-add').click();
  await expect(options.getByTestId('override-row-name')).toHaveText(['QA catch-all']);

  const url = `${APP_ORIGIN}/en-signup.html`;
  const page = await context.newPage();
  await page.goto(url);
  const tabId = await tabIdOf(serviceWorker, url);
  await runCommand(serviceWorker, COMMANDS.fillPage, tabId);
  const { email } = await storedRecord(serviceWorker, tabId);
  expect(email).toMatch(/^[a-z]+\.[a-z]+@qa\.company\.jp$/);
  await expect(page.locator('[name=contact]')).toHaveValue(email);
  await expect(page.locator('[name=contact2]')).toHaveValue(email);
});
