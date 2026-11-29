import type { Page } from '@playwright/test';
import { COMMANDS } from '../../src/shared/actions';
import type { JaRecord, PersonRecord } from '../../src/shared/record';
import { FIXTURE_PORT } from '../../fixtures/vite.config';
import { APP_ORIGIN, expect, test } from './extension';
import { required, runCommand, storedRecord, tabIdOf } from './helpers';

const URL_FRAMES = `${APP_ORIGIN}/frames.html`;
const OTHER_ORIGIN = `http://other.localhost:${String(FIXTURE_PORT)}`;

async function openFrames(page: Page): Promise<void> {
  await page.goto(URL_FRAMES);
  await expect(page.locator('#open-host input')).toBeAttached();
  await expect(page.frameLocator('#same').locator('#company')).toBeAttached();
  await expect(page.frameLocator('#other').locator('#otherLastName')).toBeAttached();
  await expect(page.frameLocator('#blank').locator('#phone')).toBeAttached();
  await expect(page.frameLocator('#srcdoc').locator('#kana_sei')).toBeAttached();
  await expect(page.frameLocator('#sandboxed').locator('#sandboxFirstName')).toBeAttached();
}

function asJa(record: PersonRecord): JaRecord {
  if (record.locale !== 'ja') throw new Error(`Expected a JA record, got ${record.locale}`);
  return record;
}

test('"Fill page" fills shadow roots and every reachable frame from one person', async ({
  context,
  serviceWorker,
}) => {
  const page = await context.newPage();
  await openFrames(page);
  const tabId = await tabIdOf(serviceWorker, URL_FRAMES);

  const report = required(await runCommand(serviceWorker, COMMANDS.fillPage, tabId), 'a report');
  const record = asJa(await storedRecord(serviceWorker, tabId));

  // The kana field in the srcdoc frame upgrades the whole fill, top frame included.
  expect(report.locale).toEqual({ locale: 'ja', upgrade: { from: 'en', because: 'kanaFamily' } });
  const byKey = Object.fromEntries(
    report.fields.map((f) => [f.key, { top: f.frameId === undefined, value: f.value }]),
  );
  expect(byKey).toEqual({
    firstName: { top: true, value: record.name.given },
    lastName: { top: true, value: record.name.family },
    email: { top: true, value: record.email },
    company: { top: false, value: record.company.name },
    phone: { top: false, value: record.phone },
    kana_sei: { top: false, value: record.name.kana.family },
    sandboxFirstName: { top: false, value: record.name.given },
  });
  expect(report.fields.every((f) => f.outcome === 'filled')).toBe(true);
  expect(report.unreachable).toEqual([OTHER_ORIGIN]);

  await expect(page.locator('#firstName')).toHaveValue(record.name.given);
  await expect(page.locator('#open-host input')).toHaveValue(record.name.family);
  // The closed root's field is out of the test's reach; the host mirrors its value.
  await expect(page.locator('#closed-host')).toHaveAttribute('data-value', record.email);
  await expect(page.frameLocator('#same').locator('#company')).toHaveValue(record.company.name);
  await expect(page.frameLocator('#blank').locator('#phone')).toHaveValue(record.phone);
  await expect(page.frameLocator('#srcdoc').locator('#kana_sei')).toHaveValue(
    record.name.kana.family,
  );
  await expect(page.frameLocator('#sandboxed').locator('#sandboxFirstName')).toHaveValue(
    record.name.given,
  );
  await expect(page.frameLocator('#other').locator('#otherLastName')).toHaveValue('');
});

test('the popup lists unreachable frames, asks for them in one grant, and Re-fill reuses the person', async ({
  context,
  serviceWorker,
  extensionId,
}) => {
  const page = await context.newPage();
  await openFrames(page);
  const tabId = await tabIdOf(serviceWorker, URL_FRAMES);
  await runCommand(serviceWorker, COMMANDS.fillPage, tabId);
  const record = asJa(await storedRecord(serviceWorker, tabId));
  // The page edits a filled field; Re-fill must put the same person back.
  await page.frameLocator('#same').locator('#company').fill('edited');

  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html?tabId=${String(tabId)}`);
  await expect(popup.getByTestId('unreachable-origin')).toHaveText([OTHER_ORIGIN]);

  // Chrome's permission prompt is browser UI no automation can answer, so the
  // test stands in for the user's "Allow" and records what was asked. The real
  // grant reaching the frame is checked by `pnpm e2e:manual`.
  await popup.evaluate(() => {
    const asked: unknown[] = [];
    Reflect.set(globalThis, '__asked', asked);
    chrome.permissions.request = (permissions: chrome.permissions.Permissions) => {
      asked.push(permissions);
      return Promise.resolve(true);
    };
  });
  await popup.getByTestId('grant-access').click();
  await expect(popup.getByTestId('refill')).toBeVisible();
  expect(await popup.evaluate((): unknown => Reflect.get(globalThis, '__asked'))).toEqual([
    { origins: ['http://other.localhost/*'] },
  ]);

  await popup.getByTestId('refill').click();
  await expect(page.frameLocator('#same').locator('#company')).toHaveValue(record.company.name);
  expect(await storedRecord(serviceWorker, tabId)).toEqual(record);
});
