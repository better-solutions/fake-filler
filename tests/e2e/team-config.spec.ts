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

function config(rules: unknown[], settings: Record<string, unknown> = {}): string {
  return JSON.stringify({
    $schema: 'https://example.com/form-filler.config.schema.json',
    format: 'form-filler-config',
    schemaVersion: 1,
    name: 'Acme QA',
    source: 'https://example.com/qa/form-filler.config.json',
    exportedAt: '2026-01-01T00:00:00.000Z',
    rules,
    overrides: [],
    settings,
  });
}

const COMPANY_RULE = {
  id: 'team-company',
  name: 'Team company',
  enabled: true,
  match: { name: 'f9' },
  action: { kind: 'value', template: 'Team Corp' },
};

test('a team config imports as a locked layer that fills, toggles, duplicates and removes', async ({
  context,
  serviceWorker,
  extensionId,
}) => {
  const page = await context.newPage();
  const url = `${APP_ORIGIN}/en-signup.html`;
  await page.goto(url);
  const tabId = await tabIdOf(serviceWorker, url);

  const options = await context.newPage();
  await options.goto(`chrome-extension://${extensionId}/options.html`);
  await options.getByTestId('nav-team').click();
  await expect(options.getByTestId('team-none')).toBeVisible();

  // An invalid file is rejected whole, with path-level errors.
  await options.getByTestId('team-paste-open').click();
  await options
    .getByTestId('team-paste')
    .fill(config([COMPANY_RULE, { ...COMPANY_RULE, match: { label: '/(/' } }]));
  await options.getByTestId('team-paste-check').click();
  await expect(options.getByTestId('team-error')).toHaveText([
    'rules[1].id: duplicate id "team-company"',
    /^rules\[1\]\.match\.label: Invalid regex/,
  ]);

  // A valid one shows a diff, then imports.
  await options.getByTestId('team-paste').fill(config([COMPANY_RULE], { defaultLocale: 'en' }));
  await options.getByTestId('team-paste-check').click();
  await expect(options.getByTestId('team-diff-rules')).toContainText('+ Team company');
  await expect(options.getByTestId('team-diff-settings')).toContainText('defaultLocale —→en');
  await options.getByTestId('team-confirm').click();
  await expect(options.getByTestId('team-header')).toContainText('Team: Acme QA');
  await expect(options.getByTestId('team-header')).toContainText('exported 2026-01-01');
  await expect(options.getByTestId('team-stale')).toBeVisible();
  await expect(options.getByTestId('team-source')).toBeVisible();
  await expect(options.getByTestId('team-chip')).toHaveText('Acme QA');

  // The team rule fills, badged as team in the report.
  const report = await fillVia(serviceWorker, tabId);
  const company = report.fields.find((field) => field.rule?.id === 'team-company');
  expect(company?.value).toBe('Team Corp');
  expect(company?.rule?.layer).toBe('team');
  expect(report.teamConfig).toMatchObject({
    name: 'Acme QA',
    exportedAt: '2026-01-01T00:00:00.000Z',
  });

  // Settings: the team default shows as `team`.
  await options.getByTestId('nav-settings').click();
  await expect(options.getByTestId('default-locale-source')).toHaveText('team');

  // The list: locked team row; off for me; duplicate opens an editable copy.
  await options.getByTestId('nav-rules').click();
  const teamRow = options.locator('[data-testid="rule-row"][data-layer="team"]');
  await expect(teamRow.getByTestId('row-team-badge')).toHaveText('team');
  await expect(teamRow).toHaveAttribute('draggable', 'false');
  await teamRow.getByRole('switch').click();
  const off = await fillVia(serviceWorker, tabId);
  expect(off.fields.some((field) => field.rule?.id === 'team-company')).toBe(false);
  await teamRow.getByRole('button').first().click();
  await expect(options.getByTestId('team-readonly')).toBeVisible();
  await expect(options.getByTestId('rule-save')).toHaveCount(0);
  await options.getByTestId('rule-duplicate').click();
  await expect(options.getByTestId('rule-save')).toBeVisible();
  await expect(options.locator('[data-testid="rule-row"][data-layer="mine"]')).toHaveCount(1);

  // Remove: the layer goes, the personal copy stays.
  await options.getByTestId('nav-team').click();
  await options.getByTestId('team-remove').click();
  await expect(options.getByTestId('team-none')).toBeVisible();
  await expect(options.getByTestId('team-chip')).toHaveCount(0);
  const after = await fillVia(serviceWorker, tabId);
  expect(after.teamConfig).toBeNull();
  expect(after.fields.find((field) => field.key === 'f9')?.value).toBe('Team Corp');
});
