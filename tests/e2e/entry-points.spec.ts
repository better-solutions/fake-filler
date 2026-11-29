import type { Page } from '@playwright/test';
import { COMMANDS, MENU_ITEMS } from '../../src/shared/actions';
import { APP_ORIGIN, expect, test } from './extension';
import { badgeOf, clickMenu, PINNED, required, runCommand, storedRecord, tabIdOf } from './helpers';

const URL_SCOPES = `${APP_ORIGIN}/scopes.html`;
const PAGE_KEYS = ['email', 'company', 'firstName', 'lastName', 'loose', 'shadowEmail'];
const GREEN = [22, 163, 74, 255];
const AMBER = [217, 119, 6, 255];

async function openScopes(page: Page): Promise<void> {
  await page.goto(URL_SCOPES);
  // The shadow field is rendered by a custom element.
  await expect(page.locator('#shadowEmail')).toBeAttached();
}

async function values(page: Page): Promise<Record<string, string>> {
  return page.evaluate(() => {
    const ids = ['email', 'company', 'firstName', 'lastName', 'loose'];
    const out: Record<string, string> = {};
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el instanceof HTMLInputElement) out[id] = el.value;
    }
    const shadow = document.getElementById('card')?.shadowRoot?.getElementById('shadowEmail');
    if (shadow instanceof HTMLInputElement) out.shadowEmail = shadow.value;
    return out;
  });
}

test.describe('commands', () => {
  test('"Fill page" fills every field with a new person and shows a green count', async ({
    context,
    serviceWorker,
  }) => {
    const page = await context.newPage();
    await openScopes(page);
    const tabId = await tabIdOf(serviceWorker, URL_SCOPES);

    const report = required(await runCommand(serviceWorker, COMMANDS.fillPage, tabId), 'a report');
    expect(report.scope).toBe('page');
    expect(report.fields.map((f) => f.key)).toEqual(PAGE_KEYS);
    expect(await badgeOf(serviceWorker, tabId)).toEqual({ text: '6', color: GREEN });

    // The outline overlay is drawn, in a closed shadow root.
    const overlay = page.locator('fake-filler-overlay');
    await expect(overlay).toBeAttached();
    expect(await overlay.evaluate((host) => host.shadowRoot)).toBeNull();
    // Every outline here is green, so the overlay fades away by itself.
    await expect(overlay).not.toBeAttached({ timeout: 5000 });

    // A new page clears the badge.
    await page.reload();
    await expect.poll(async () => (await badgeOf(serviceWorker, tabId)).text).toBe('');
  });

  test('"Fill page (same person)" reuses the tab person; "Fill page" makes a new one', async ({
    context,
    serviceWorker,
  }) => {
    const page = await context.newPage();
    await openScopes(page);
    const tabId = await tabIdOf(serviceWorker, URL_SCOPES);

    // No person yet: the same-person fill makes one.
    const first = required(
      await runCommand(serviceWorker, COMMANDS.fillPageSamePerson, tabId),
      'a report',
    );
    expect(first.seed).toBe(PINNED.seed);

    const same = required(
      await runCommand(serviceWorker, COMMANDS.fillPageSamePerson, tabId, { seed: 1 }),
      'a report',
    );
    expect(same.seed).toBe(PINNED.seed);

    const fresh = required(
      await runCommand(serviceWorker, COMMANDS.fillPage, tabId, { seed: 1 }),
      'a report',
    );
    expect(fresh.seed).toBe(1);
    expect((await storedRecord(serviceWorker, tabId)).seed).toBe(1);
  });

  test('"Fill page as JA/EN" fill with that locale', async ({ context, serviceWorker }) => {
    const page = await context.newPage();
    await openScopes(page);
    const tabId = await tabIdOf(serviceWorker, URL_SCOPES);

    const ja = required(await runCommand(serviceWorker, COMMANDS.fillPageAsJa, tabId), 'a report');
    expect(ja.locale).toEqual({ locale: 'ja' });
    const en = required(await runCommand(serviceWorker, COMMANDS.fillPageAsEn, tabId), 'a report');
    expect(en.locale).toEqual({ locale: 'en' });
  });

  test('a restricted page gets a "–" badge and the popup explains why', async ({
    context,
    serviceWorker,
    extensionId,
  }) => {
    const page = await context.newPage();
    const url = `chrome-extension://${extensionId}/options.html`;
    await page.goto(url);
    const tabId = await tabIdOf(serviceWorker, url);

    expect(await runCommand(serviceWorker, COMMANDS.fillPage, tabId)).toBeUndefined();
    expect((await badgeOf(serviceWorker, tabId)).text).toBe('–');

    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${extensionId}/popup.html?tabId=${String(tabId)}`);
    await expect(popup.getByTestId('restricted')).toContainText('can’t be filled');
  });
});

test.describe('context menu', () => {
  test('"Fill this form" fills only the form around the right-clicked field', async ({
    context,
    serviceWorker,
    extensionId,
  }) => {
    const page = await context.newPage();
    await openScopes(page);
    const tabId = await tabIdOf(serviceWorker, URL_SCOPES);

    await page.locator('#lastName').click({ button: 'right' });
    const report = required(
      await clickMenu(serviceWorker, { menuItemId: MENU_ITEMS.fillForm, frameId: 0 }, tabId),
      'a report',
    );
    const record = await storedRecord(serviceWorker, tabId);
    expect(report.scope).toBe('form');
    expect(report.fields.map((f) => f.key)).toEqual(['firstName', 'lastName']);
    expect(await values(page)).toMatchObject({
      email: '',
      company: '',
      firstName: record.name.given,
      lastName: record.name.family,
      loose: '',
    });

    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${extensionId}/popup.html?tabId=${String(tabId)}`);
    await expect(popup.getByTestId('report-scope')).toHaveText('form');
  });

  test('"Fill this form" outside any form fills the page and notes it', async ({
    context,
    serviceWorker,
  }) => {
    const page = await context.newPage();
    await openScopes(page);
    const tabId = await tabIdOf(serviceWorker, URL_SCOPES);

    await page.locator('#loose').click({ button: 'right' });
    const report = required(
      await clickMenu(serviceWorker, { menuItemId: MENU_ITEMS.fillForm, frameId: 0 }, tabId),
      'a report',
    );
    expect(report.fields.map((f) => f.key)).toEqual(PAGE_KEYS);
    expect(report.note).toBe('no form around the focused field; filled the page');
  });

  test('"Fill this field" fills the right-clicked field from the tab person', async ({
    context,
    serviceWorker,
  }) => {
    const page = await context.newPage();
    await openScopes(page);
    const tabId = await tabIdOf(serviceWorker, URL_SCOPES);

    // No person yet: the field fill makes one and keeps it.
    await page.locator('#email').click({ button: 'right' });
    const first = required(
      await clickMenu(serviceWorker, { menuItemId: MENU_ITEMS.fillField, frameId: 0 }, tabId),
      'a report',
    );
    const record = await storedRecord(serviceWorker, tabId);
    expect(first.scope).toBe('field');
    expect(first.fields.map((f) => f.key)).toEqual(['email']);
    expect(await values(page)).toMatchObject({ email: record.email, company: '' });

    // A second field fill reuses that person, whatever seed is asked for.
    await page.locator('#company').click({ button: 'right' });
    const second = required(
      await clickMenu(serviceWorker, { menuItemId: MENU_ITEMS.fillField, frameId: 0 }, tabId, {
        seed: 1,
      }),
      'a report',
    );
    expect(second.seed).toBe(record.seed);
    expect(await values(page)).toMatchObject({
      email: record.email,
      company: record.company.name,
      firstName: '',
    });
  });

  test('"Fill this field" reaches a field inside a shadow root', async ({
    context,
    serviceWorker,
  }) => {
    const page = await context.newPage();
    await openScopes(page);
    const tabId = await tabIdOf(serviceWorker, URL_SCOPES);

    await page.locator('#shadowEmail').click({ button: 'right' });
    const report = required(
      await clickMenu(serviceWorker, { menuItemId: MENU_ITEMS.fillField, frameId: 0 }, tabId),
      'a report',
    );
    const record = await storedRecord(serviceWorker, tabId);
    expect(report.fields.map((f) => f.key)).toEqual(['shadowEmail']);
    expect(await values(page)).toMatchObject({ shadowEmail: record.email, email: '' });
  });

  test('"Fill this field" with no field under the cursor fills nothing and says so', async ({
    context,
    serviceWorker,
  }) => {
    const page = await context.newPage();
    await openScopes(page);
    const tabId = await tabIdOf(serviceWorker, URL_SCOPES);

    await page.locator('h1').click({ button: 'right' });
    const report = required(
      await clickMenu(serviceWorker, { menuItemId: MENU_ITEMS.fillField, frameId: 0 }, tabId),
      'a report',
    );
    expect(report.fields).toEqual([]);
    expect(report.note).toBe('no field under cursor');
    expect(await badgeOf(serviceWorker, tabId)).toEqual({ text: '0', color: AMBER });
  });

  test('"Fill page" and "Fill page as JA/EN" fill the whole page', async ({
    context,
    serviceWorker,
  }) => {
    const page = await context.newPage();
    await openScopes(page);
    const tabId = await tabIdOf(serviceWorker, URL_SCOPES);
    const menu = (menuItemId: string): ReturnType<typeof clickMenu> =>
      clickMenu(serviceWorker, { menuItemId, frameId: 0 }, tabId);

    const all = required(await menu(MENU_ITEMS.fillPage), 'a report');
    expect(all.fields.map((f) => f.key)).toEqual(PAGE_KEYS);
    expect(required(await menu(MENU_ITEMS.fillPageAsJa), 'a report').locale).toEqual({
      locale: 'ja',
    });
    expect(required(await menu(MENU_ITEMS.fillPageAsEn), 'a report').locale).toEqual({
      locale: 'en',
    });
  });
});
