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

test('a rule made on the options page decides the next fill', async ({
  context,
  serviceWorker,
  extensionId,
}) => {
  const options = await context.newPage();
  await options.goto(`chrome-extension://${extensionId}/options.html`);
  await expect(options.getByTestId('editor-empty')).toHaveText('Select a rule');

  await options.getByTestId('new-rule').click();
  // No condition: rejected on save with a path-level error.
  await options.getByTestId('rule-template').fill('acme-{nope}');
  await options.getByTestId('rule-save').click();
  await expect(options.locator('[data-testid=rule-error][data-path=match]')).toBeVisible();
  await expect(
    options.locator('[data-testid=rule-error][data-path="action.template"]'),
  ).toContainText('Unknown placeholder {nope}');

  await options.getByTestId('rule-name').fill('Company fixed');
  await options.getByTestId('rule-label').fill('company');
  await options.getByTestId('rule-template').fill('Acme {family}');
  await expect(options.getByTestId('rule-sample-en')).toHaveText(/^Acme [a-z]+$/);
  await options.getByTestId('rule-save').click();
  await expect(options.getByTestId('rule-row-name')).toHaveText(['Company fixed']);

  // A second rule, dragged above the first: list order is evaluation order.
  await options.getByTestId('new-rule').click();
  await options.getByTestId('rule-name-match').fill('company');
  await options.getByTestId('rule-action-skip').click();
  await options.getByTestId('rule-save').click();
  await expect(options.getByTestId('rule-row-name')).toHaveText([
    'Company fixed',
    'name "company" → skip',
  ]);
  await options.getByTestId('rule-row').nth(1).dragTo(options.getByTestId('rule-row').nth(0));
  await expect(options.getByTestId('rule-row-name')).toHaveText([
    'name "company" → skip',
    'Company fixed',
  ]);
  // Disabled, so the value rule below it decides.
  await options.getByTestId('rule-toggle').nth(0).click();

  const page = await context.newPage();
  const url = `${APP_ORIGIN}/plain-form.html`;
  await page.goto(url);
  const report = await fillVia(serviceWorker, await tabIdOf(serviceWorker, url));
  const company = report.fields.find((field) => field.key === 'company');
  expect(company).toMatchObject({
    decidedBy: 'rule',
    rule: { name: 'Company fixed' },
    outcome: 'filled',
  });
  expect(company?.value).toMatch(/^Acme [a-z]+$/);
  await expect(page.locator('[name=company]')).toHaveValue(company?.value ?? '');
});
