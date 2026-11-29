import type { Page, Worker } from '@playwright/test';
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

async function pasteRule(options: Page, rule: object): Promise<void> {
  await options.getByTestId('paste-rule').click();
  await options.getByTestId('paste-rule-text').fill(JSON.stringify(rule));
  await options.getByTestId('paste-rule-add').click();
}

const skip = { kind: 'skip' };

test('site rules run before global ones, and the Sites view and popup show them', async ({
  context,
  serviceWorker,
  extensionId,
}) => {
  const host = new URL(APP_ORIGIN).host;
  const options = await context.newPage();
  await options.goto(`chrome-extension://${extensionId}/options.html`);
  await pasteRule(options, {
    id: 'global-company',
    name: 'Global company',
    enabled: true,
    match: { name: 'company' },
    action: { kind: 'value', template: 'Global Co' },
  });
  await pasteRule(options, {
    id: 'other-site',
    name: 'Other site',
    enabled: true,
    sites: ['*.example.com'],
    match: { name: 'company' },
    action: skip,
  });

  // The popup link opens the Sites view with the origin selected.
  await options.goto(
    `chrome-extension://${extensionId}/options.html?origin=${encodeURIComponent(APP_ORIGIN)}`,
  );
  await expect(options.getByTestId('site-header-origin')).toHaveText(APP_ORIGIN);
  await expect(options.getByTestId('site-access')).toHaveText('full access granted');
  await expect(options.getByTestId('site-locale-source')).toHaveText('default');
  await expect(options.getByTestId('globals-toggle')).toHaveText('▸ then 1 global rule');

  // A new rule on a selected site starts scoped to it; a path is rejected on save.
  await options.getByTestId('new-rule').click();
  await expect(options.getByTestId('rule-sites')).toHaveValue(host);
  await options.getByTestId('rule-sites').fill(`${host}/signup`);
  await options.getByTestId('rule-name').fill('Site company');
  await options.getByTestId('rule-name-match').fill('company');
  await options.getByTestId('rule-template').fill('Site Co');
  await options.getByTestId('rule-save').click();
  await expect(options.locator('[data-testid=rule-error][data-path=sites]')).toContainText(
    'Paths are not supported',
  );
  await options.getByTestId('rule-sites').fill(host);
  await options.getByTestId('rule-save').click();
  await pasteRule(options, {
    id: 'site-unmatched',
    name: 'Never matches',
    enabled: true,
    sites: [host],
    match: { selector: '#nope' },
    action: skip,
  });
  await expect(options.getByTestId('site-tier').getByTestId('rule-row-name')).toHaveText([
    'Site company',
    'Never matches',
  ]);
  await expect(options.getByTestId('site-rule-count')).toHaveText('2 site rules');

  // A global rule can't be dropped into the site tier.
  await options.getByTestId('globals-toggle').click();
  await options
    .getByTestId('global-tier')
    .getByTestId('rule-row')
    .dragTo(options.getByTestId('site-tier').getByTestId('rule-row').first());
  await expect(options.getByTestId('global-tier').getByTestId('rule-row-name')).toHaveText([
    'Global company',
  ]);

  const page = await context.newPage();
  const url = `${APP_ORIGIN}/plain-form.html`;
  await page.goto(url);
  const tabId = await tabIdOf(serviceWorker, url);
  const report = await fillVia(serviceWorker, tabId);
  expect(report.fields.find((field) => field.key === 'company')).toMatchObject({
    rule: { name: 'Site company' },
    value: 'Site Co',
  });
  expect(report.unmatchedSiteRules).toEqual([{ id: 'site-unmatched', name: 'Never matches' }]);

  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html?tabId=${String(tabId)}`);
  await expect(popup.getByTestId('site-rules-link')).toHaveText(
    '2 site rules active for this site',
  );
  await expect(popup.getByTestId('report-unmatched-rule')).toHaveText(
    'site rule “Never matches” matched no field',
  );

  // Disable all acts on the site rules only; the global rule decides again.
  await options.getByTestId('site-disable-all').click();
  await expect(options.getByTestId('global-tier').getByTestId('rule-toggle')).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await expect(popup.getByTestId('site-rules-link')).toHaveText(
    '0 site rules active for this site',
  );
  const again = await fillVia(serviceWorker, tabId);
  expect(again.fields.find((field) => field.key === 'company')).toMatchObject({
    rule: { name: 'Global company' },
    value: 'Global Co',
  });
});
