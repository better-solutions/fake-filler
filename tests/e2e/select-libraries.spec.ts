import type { Page } from '@playwright/test';
import { APP_ORIGIN, expect, test } from './extension';
import { PINNED, required, tabIdOf } from './helpers';

const URL_SELECTS = `${APP_ORIGIN}/select-libraries.html`;

async function stateOf(page: Page, id: string): Promise<unknown> {
  const state: unknown = JSON.parse((await page.locator(`#${id}`).textContent()) ?? 'null');
  return state;
}

const LABEL_TO_VALUE: Readonly<Record<string, string>> = {
  Basic: 'basic',
  Pro: 'pro',
  Enterprise: 'ent',
};

test('"Fill page" drives Select2, Tom Select, Choices.js and react-select from the isolated world', async ({
  context,
  serviceWorker,
}) => {
  const page = await context.newPage();
  await page.goto(URL_SELECTS);
  await expect(page.locator('body[data-ready=true]')).toBeAttached();
  const tabId = await tabIdOf(serviceWorker, URL_SELECTS);

  const report = required(
    await serviceWorker.evaluate(
      async ([id, options]) => {
        const hook = globalThis.__fakeFillerTest;
        if (hook === undefined) throw new Error('Test hook missing: build with --mode e2e');
        return hook.fillPage(id, options);
      },
      [tabId, { ...PINNED, fillAs: 'en' }] as const,
    ),
    'a fill report',
  );

  const fields = report.fields.filter((f) => f.reason !== 'hidden input');
  expect(fields.map((f) => [f.key, f.driver])).toEqual([
    ['s2Plan', 'select2'],
    ['s2Tags', 'select2'],
    ['tsPlan', 'tom-select'],
    ['tsTags', 'tom-select'],
    ['chPlan', 'choices'],
    ['chTags', 'choices'],
    ['rsPlan', 'generic-aria'],
    ['rsTags', 'generic-aria'],
    ['rsPref', 'generic-aria'],
  ]);
  expect(fields.filter((f) => f.outcome === 'failed')).toEqual([]);

  // Each library holds exactly the option the report names.
  const value = (key: string): string | undefined => {
    const label = fields.find((f) => f.key === key)?.value ?? '';
    return LABEL_TO_VALUE[label] ?? label;
  };
  await expect
    .poll(() => stateOf(page, 'select-libraries-state'))
    .toEqual({
      s2Plan: value('s2Plan'),
      s2Tags: [value('s2Tags')],
      tsPlan: value('tsPlan'),
      tsTags: [value('tsTags')],
      chPlan: value('chPlan'),
      chTags: [value('chTags')],
    });
  await expect
    .poll(() => stateOf(page, 'react-select-state'))
    .toEqual({ plan: value('rsPlan'), tags: [value('rsTags')], pref: value('rsPref') });
});
