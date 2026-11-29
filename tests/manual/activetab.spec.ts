import type { Worker } from '@playwright/test';
import { FIXTURE_PORT } from '../../fixtures/vite.config';
import { parseTabSession, type TabSession } from '../../src/shared/session';
import { APP_ORIGIN, expect, extensionTest } from '../e2e/extension';

/** The `manual` build: no host permissions, so only `activeTab` and grants give access. */
const test = extensionTest('manual', { headless: false });

const URL_FRAMES = `${APP_ORIGIN}/frames.html`;
const OTHER_ORIGIN = `http://other.localhost:${String(FIXTURE_PORT)}`;
const HUMAN_WAIT_MS = 5 * 60_000;

/**
 * The tab a human is looking at. Without host or `tabs` permission the SW
 * cannot read `tab.url`, so it cannot find the tab by URL: take the newest
 * active tab instead.
 */
async function newestActiveTabId(serviceWorker: Worker): Promise<number> {
  const tabId = await serviceWorker.evaluate(async () => {
    const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    return tabs.map((tab) => tab.id).find((id) => id !== undefined);
  });
  if (tabId === undefined) throw new Error('No active tab');
  return tabId;
}

/** Poll the tab's session until `done` accepts it: a human triggers the fill. */
async function waitForSession(
  serviceWorker: Worker,
  tabId: number,
  done: (session: TabSession) => boolean,
): Promise<TabSession> {
  let session: TabSession | undefined;
  await expect
    .poll(
      async () => {
        session = parseTabSession(
          await serviceWorker.evaluate(async (id) => {
            const key = `tab:${String(id)}`;
            return (await chrome.storage.session.get(key))[key];
          }, tabId),
        );
        return session !== undefined && done(session);
      },
      { timeout: HUMAN_WAIT_MS, intervals: [500] },
    )
    .toBe(true);
  if (session === undefined) throw new Error('No session');
  return session;
}

function say(message: string): void {
  console.log(`\n>>> ${message}\n`);
}

test('activeTab alone reaches same-origin, about:blank and srcdoc frames; a grant reaches the cross-origin one', async ({
  context,
  serviceWorker,
  extensionId,
}) => {
  const page = await context.newPage();
  await page.goto(URL_FRAMES);
  await page.bringToFront();
  const tabId = await newestActiveTabId(serviceWorker);

  say(
    'Click into the "Frames and shadow roots" page, then press the "Fill page" shortcut (Alt+Shift+F).',
  );
  const { record, report } = await waitForSession(serviceWorker, tabId, () => true);
  const filled = (key: string): string | undefined =>
    report.fields.find((f) => f.key === key && f.outcome === 'filled')?.value;

  // Top frame, open and closed shadow roots.
  expect(filled('firstName')).toBe(record.name.given);
  expect(filled('lastName')).toBe(record.name.family);
  expect(filled('email')).toBe(record.email);
  // activeTab reaches the same-origin, about:blank and srcdoc child frames.
  expect(filled('company')).toBe(record.company.name);
  expect(filled('phone')).toBe(record.phone);
  expect(filled('kana_sei')).toBeDefined();
  // The cross-origin frame needs a grant (whether activeTab reaches the sandboxed one is recorded, not required).
  expect(report.unreachable).toContain(OTHER_ORIGIN);
  console.log('Unreachable before the grant:', report.unreachable);

  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html?tabId=${String(tabId)}`);
  await popup.getByTestId('grant-access').click();
  say(`Click "Allow" in Chrome's prompt to grant ${OTHER_ORIGIN}.`);
  await expect(popup.getByTestId('refill')).toBeVisible({ timeout: HUMAN_WAIT_MS });
  await popup.getByTestId('refill').click();

  const refilled = await waitForSession(
    serviceWorker,
    tabId,
    (session) => session.report.filledAt > report.filledAt,
  );
  expect(refilled.record).toEqual(record);
  expect(refilled.report.unreachable).toBeUndefined();
  await expect(page.frameLocator('#other').locator('#otherLastName')).toHaveValue(
    record.name.family,
  );

  // Leave the grant behind for the next run's "before" state.
  await serviceWorker.evaluate(() =>
    chrome.permissions.remove({ origins: ['http://other.localhost/*'] }),
  );
});
