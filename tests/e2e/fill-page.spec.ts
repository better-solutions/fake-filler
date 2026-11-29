import type { Page, Worker } from '@playwright/test';
import type { Locale } from '../../src/shared/locale';
import { passwordFrom } from '../../src/engine/format/value';
import type { EnRecord, JaRecord, PersonRecord } from '../../src/shared/record';
import type { FillReport } from '../../src/shared/report';
import { parseTabSession } from '../../src/shared/session';
import { APP_ORIGIN, expect, test } from './extension';
import { normalizeReport } from './report';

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

/** Every e2e fill pins the record: the same seed and "today" give the same person. */
const PINNED = { seed: 20261128, now: Date.UTC(2026, 10, 28) };

async function fillVia(
  serviceWorker: Worker,
  tabId: number,
  extra: { fillAs?: Locale } = {},
): Promise<FillReport> {
  return serviceWorker.evaluate(
    async ([id, options]) => {
      const hook = globalThis.__fakeFillerTest;
      if (hook === undefined) throw new Error('Test hook missing: build with --mode e2e');
      return hook.fillPage(id, options);
    },
    [tabId, { ...PINNED, ...extra }] as const,
  );
}

async function openPopup(page: Page, extensionId: string, tabId: number): Promise<void> {
  await page.goto(`chrome-extension://${extensionId}/popup.html?tabId=${String(tabId)}`);
}

async function storedRecord(serviceWorker: Worker, tabId: number): Promise<PersonRecord> {
  const stored = await serviceWorker.evaluate(async (id) => {
    const key = `tab:${String(id)}`;
    return (await chrome.storage.session.get(key))[key];
  }, tabId);
  const session = parseTabSession(stored);
  if (session === undefined) throw new Error(`No session stored for tab ${String(tabId)}`);
  return session.record;
}

function asEn(record: PersonRecord): EnRecord {
  if (record.locale !== 'en') throw new Error(`Expected an EN record, got ${record.locale}`);
  return record;
}

function asJa(record: PersonRecord): JaRecord {
  if (record.locale !== 'ja') throw new Error(`Expected a JA record, got ${record.locale}`);
  return record;
}

test('"Fill page" fills the plain form from one person and the popup shows the report', async ({
  context,
  serviceWorker,
  extensionId,
}) => {
  const page = await context.newPage();
  const url = `${APP_ORIGIN}/plain-form.html`;
  await page.goto(url);
  const tabId = await tabIdOf(serviceWorker, url);

  const report = await fillVia(serviceWorker, tabId);
  const record = await storedRecord(serviceWorker, tabId);

  expect(report.pageUrl).toBe(url);
  expect(report.seed).toBe(PINNED.seed);
  expect(record.seed).toBe(PINNED.seed);
  expect(report.fields.map((f) => [f.key, f.fieldType, f.decidedBy, f.outcome, f.value])).toEqual([
    ['firstName', 'givenName', 'label', 'filled', record.name.given],
    ['lastName', 'familyName', 'label', 'filled', record.name.family],
    ['company', 'company', 'label', 'filled', record.company.name],
    ['agree', 'generic', 'generic', 'generic', 'true'],
  ]);
  await expect(page.locator('#agree')).toBeChecked();
  expect(await readState(page)).toEqual({
    firstName: record.name.given,
    lastName: record.name.family,
    company: record.company.name,
    submits: 0,
  });

  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html?tabId=${String(tabId)}`);
  await expect(popup.getByTestId('report-page')).toHaveText('/plain-form.html');
  await expect(popup.getByTestId('report-seed')).toHaveText(String(PINNED.seed));
  await expect(popup.getByTestId('report-field')).toHaveText([
    new RegExp(`First name\\s*givenName\\s*·\\s*label\\s*${record.name.given}\\s*filled`),
    new RegExp(`Last name\\s*familyName\\s*·\\s*label\\s*${record.name.family}\\s*filled`),
    /Company\s*company\s*·\s*label\s*.+\s*filled/,
    /Agree\s*generic\s*·\s*generic\s*true\s*generic/,
  ]);
});

test('the popup report jumps to a field and copies itself as JSON', async ({
  context,
  serviceWorker,
  extensionId,
}) => {
  const page = await context.newPage();
  // Short enough that the password field starts below the fold.
  await page.setViewportSize({ width: 800, height: 200 });
  const url = `${APP_ORIGIN}/en-signup.html`;
  await page.goto(url);
  const tabId = await tabIdOf(serviceWorker, url);
  const report = await fillVia(serviceWorker, tabId);

  const popup = await context.newPage();
  await openPopup(popup, extensionId, tabId);
  await expect(popup.getByTestId('report-age')).toHaveText('just now');
  await expect(popup.getByTestId('report-locale')).toHaveText('EN');

  const password = page.locator('[name="pw"]');
  await expect(password).not.toBeInViewport();
  await popup.getByTestId('report-field').filter({ hasText: 'Password' }).first().click();
  await expect(password).toBeInViewport();
  await expect(password).toBeFocused();

  // Reading the clipboard back needs a permission extension pages cannot be granted
  // here, so record what the popup writes instead.
  await popup.evaluate(() => {
    navigator.clipboard.writeText = (text: string): Promise<void> => {
      document.body.dataset.copied = text;
      return Promise.resolve();
    };
  });
  await popup.getByTestId('copy-report').click();
  await expect(popup.getByTestId('report-notice')).toHaveText('Report copied as JSON.');
  const copied: unknown = JSON.parse(
    (await popup.locator('body').getAttribute('data-copied')) ?? 'null',
  );
  expect(copied).toEqual(report);
});

test('"Fill page" fills an EN signup form with one consistent identity', async ({
  context,
  serviceWorker,
}) => {
  const page = await context.newPage();
  const url = `${APP_ORIGIN}/en-signup.html`;
  await page.goto(url);
  const tabId = await tabIdOf(serviceWorker, url);

  const report = await fillVia(serviceWorker, tabId);
  const record = asEn(await storedRecord(serviceWorker, tabId));

  expect(report.locale).toEqual({ locale: 'en' });
  expect(JSON.stringify(normalizeReport(report), null, 2)).toMatchSnapshot('en-signup-report.json');

  // The page's own model holds one person, whatever the seed produced.
  expect(await readState(page)).toMatchObject({
    firstName: record.name.given,
    lastName: record.name.family,
    dob: record.birthdate,
    gender: record.gender,
    contact: record.email,
    contact2: record.email,
    user_name: record.username,
    line1: record.address.street,
    line2: record.address.building,
    city: record.address.city,
    state: record.address.stateCode,
    postcode: record.address.zip,
    country: 'US',
    phone: record.phone,
    f9: record.company.name,
    dept_field: record.company.department,
    role: record.company.jobTitle,
    colour: 'Lorem ipsum',
    terms: 'on',
    submits: 0,
  });
  // Password and its confirmation get the same seeded password.
  const password = report.fields.find((f) => f.key === 'pw')?.value;
  expect(password).toMatch(/^\S{12}$/);
  expect(await readState(page)).toMatchObject({ pw: password, pw2: password });
});

test('"Fill page" upgrades a JA signup form to JA and fills one consistent identity', async ({
  context,
  serviceWorker,
  extensionId,
}) => {
  const page = await context.newPage();
  const url = `${APP_ORIGIN}/ja-signup.html`;
  await page.goto(url);
  const tabId = await tabIdOf(serviceWorker, url);

  const report = await fillVia(serviceWorker, tabId);
  const record = asJa(await storedRecord(serviceWorker, tabId));

  // EN is the default; the first JA-only field forces JA, and the report says why.
  expect(report.locale).toEqual({ locale: 'ja', upgrade: { from: 'en', because: 'kanaFamily' } });
  expect(JSON.stringify(normalizeReport(report), null, 2)).toMatchSnapshot('ja-signup-report.json');

  const { name, address, company } = record;
  const password = passwordFrom(record.passwordSeed);
  expect(await readState(page)).toEqual({
    sei: name.family,
    mei: name.given,
    kana_sei: name.kana.family,
    kana_mei: name.kana.given,
    name_en: name.romaji.full,
    birthday: record.birthdate,
    gender: record.gender,
    email: record.email,
    email_confirm: record.email,
    tel: record.phone,
    zip: address.zip,
    pref: String(address.prefectureCode),
    city: address.city,
    address1: `${address.town}${address.block}`,
    // The pinned person lives in a building; without one the field is filled generically.
    address2: address.building ?? 'テスト',
    address_kana: `${address.prefectureKana}${address.cityKana}${address.townKana}`,
    company: company.name,
    company_kana: company.kana,
    busho: company.department,
    yakushoku: company.jobTitle,
    login_id: record.username,
    pw: password,
    pw2: password,
    note: expect.stringMatching(/。$/),
    iro: 'テスト',
    terms: 'on',
    submits: 0,
  });

  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html?tabId=${String(tabId)}`);
  await expect(popup.getByTestId('report-locale')).toHaveText(
    'JA · upgraded from EN because of kanaFamily',
  );
  // The upgrade is per fill: nothing is saved for the site.
  await expect(popup.getByTestId('site-locale-default')).toHaveText('EN (default)');
  await expect(popup.getByRole('button', { name: 'JA', exact: true })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
});

test('"Fill page" fills split fields and option tables on a JA form from one person', async ({
  context,
  serviceWorker,
  extensionId,
}) => {
  const page = await context.newPage();
  const url = `${APP_ORIGIN}/ja-split.html`;
  await page.goto(url);
  const tabId = await tabIdOf(serviceWorker, url);

  const report = await fillVia(serviceWorker, tabId);
  const record = asJa(await storedRecord(serviceWorker, tabId));

  // No kana field: the 〒 split zip alone forces JA.
  expect(report.locale).toEqual({ locale: 'ja', upgrade: { from: 'en', because: 'zip' } });
  expect(JSON.stringify(normalizeReport(report), null, 2)).toMatchSnapshot('ja-split-report.json');

  const { name, address, birthdate } = record;
  const [zip1, zip2] = address.zip.split('-');
  const [tel1, tel2, tel3] = record.phone.split('-');
  const [home1, home2, home3] = record.landline.split('-');
  const [year, month, day] = birthdate.split('-');
  // No city or building field: 住所 holds them, but not the prefecture its sibling select holds.
  const street = `${address.city}${address.town}${address.block}`;
  expect(await readState(page)).toEqual({
    name1: name.family,
    name2: name.given,
    zip1,
    zip2,
    pref: String(address.prefectureCode).padStart(2, '0'),
    address: address.building === undefined ? street : `${street}\u3000${address.building}`,
    tel1,
    tel2,
    tel3,
    home1,
    home2,
    home3,
    birth_y: year,
    birth_m: month,
    birth_d: day,
    sex: record.gender === 'male' ? '1' : '2',
    country: 'JP',
    submits: 0,
  });
  expect(report.fields.every((f) => f.outcome === 'filled')).toBe(true);

  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html?tabId=${String(tabId)}`);
  await expect(popup.getByTestId('field-type').first()).toHaveText('fullName.1/2');
});

test('a locale set in the popup sticks to the site across fills and reloads', async ({
  context,
  serviceWorker,
  extensionId,
}) => {
  const page = await context.newPage();
  const url = `${APP_ORIGIN}/plain-form.html`;
  await page.goto(url);
  const tabId = await tabIdOf(serviceWorker, url);

  const popup = await context.newPage();
  await openPopup(popup, extensionId, tabId);
  await expect(popup.getByTestId('site-origin')).toHaveText(new URL(APP_ORIGIN).host);
  await expect(popup.getByTestId('site-locale-default')).toHaveText('EN (default)');
  await expect(popup.getByTestId('site-locale-reset')).toHaveCount(0);

  await popup.getByRole('button', { name: 'JA', exact: true }).click();
  await expect(popup.getByRole('button', { name: 'JA', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(popup.getByTestId('site-locale-reset')).toBeVisible();

  // A plain EN form, no JA-only field: only the saved setting makes it JA.
  expect((await fillVia(serviceWorker, tabId)).locale).toEqual({ locale: 'ja' });
  await page.reload();
  expect((await fillVia(serviceWorker, tabId)).locale).toEqual({ locale: 'ja' });
  expect((await storedRecord(serviceWorker, tabId)).locale).toBe('ja');

  // The setting survives the popup closing; reset returns the site to the default.
  await openPopup(popup, extensionId, tabId);
  await expect(popup.getByRole('button', { name: 'JA', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await popup.getByTestId('site-locale-reset').click();
  await expect(popup.getByTestId('site-locale-default')).toHaveText('EN (default)');
  expect((await fillVia(serviceWorker, tabId)).locale).toEqual({ locale: 'en' });
});

test('"Fill page as" saves the locale for the site, then fills with it', async ({
  context,
  serviceWorker,
  extensionId,
}) => {
  const page = await context.newPage();
  const url = `${APP_ORIGIN}/plain-form.html`;
  await page.goto(url);
  const tabId = await tabIdOf(serviceWorker, url);

  expect((await fillVia(serviceWorker, tabId, { fillAs: 'ja' })).locale).toEqual({ locale: 'ja' });
  // A later plain fill on the same origin keeps it.
  expect((await fillVia(serviceWorker, tabId)).locale).toEqual({ locale: 'ja' });

  const popup = await context.newPage();
  await openPopup(popup, extensionId, tabId);
  await expect(popup.getByRole('button', { name: 'JA', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  expect((await fillVia(serviceWorker, tabId, { fillAs: 'en' })).locale).toEqual({ locale: 'en' });
  // The open popup follows a setting saved by a fill.
  await expect(popup.getByRole('button', { name: 'EN', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('the stored "Safe phone numbers" setting reaches the fill', async ({
  context,
  serviceWorker,
}) => {
  await serviceWorker.evaluate(async () => {
    await chrome.storage.local.set({
      config: {
        schemaVersion: 1,
        personal: { rules: [], overrides: [], settings: { safePhones: true } },
        team: null,
        disabledTeamRuleIds: [],
      },
    });
  });
  const page = await context.newPage();
  const url = `${APP_ORIGIN}/ja-signup.html`;
  await page.goto(url);
  const tabId = await tabIdOf(serviceWorker, url);

  const report = await fillVia(serviceWorker, tabId);
  const record = asJa(await storedRecord(serviceWorker, tabId));
  expect(report.fields.find((f) => f.key === 'tel')?.value).toBe(
    `090-0000-${record.phone.slice(-4)}`,
  );
});

test('popup says there is no fill yet for an untouched tab', async ({ context, extensionId }) => {
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html?tabId=999999`);
  await expect(popup.getByTestId('empty-report')).toBeVisible();
});
