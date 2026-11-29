import type { Page } from '@playwright/test';
import { APP_ORIGIN, expect, test } from './extension';
import { PINNED, required, tabIdOf } from './helpers';

const URL_DATES = `${APP_ORIGIN}/date-widgets.html`;

async function stateOf(page: Page, id: string): Promise<unknown> {
  return JSON.parse((await page.locator(`#${id}`).textContent()) ?? 'null');
}

test('"Fill page" fills every date widget, flatpickr through its own API in the MAIN world', async ({
  context,
  serviceWorker,
}) => {
  const page = await context.newPage();
  await page.goto(URL_DATES);
  await expect(page.locator('body[data-ready=true]')).toBeAttached();
  await expect(page.locator('#vDate')).toBeAttached();
  const tabId = await tabIdOf(serviceWorker, URL_DATES);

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

  // No label names a birthdate, so every widget gets the generic date.
  const date = '1990-04-05';
  await expect
    .poll(() => stateOf(page, 'date-pickers-state'))
    .toEqual({
      jqui: date,
      bsdp: date,
      pika: date,
      vanilla: date,
      vanillaDmy: date,
      fp: date,
      fpAlt: date,
    });
  await expect
    .poll(() => stateOf(page, 'react-dates-state'))
    .toEqual({
      antd: date,
      antdDmy: date,
      mui: date,
      muiDmy: date,
      rdp: date,
      rdpDmy: date,
      submits: 0,
    });
  await expect
    .poll(() => stateOf(page, 'vue-dates-state'))
    .toEqual({ elDate: date, elDmy: date, elRange: null, vDate: date, submits: 0 });
  expect(await page.locator('#date-pickers-submits').textContent()).toBe('0');

  const flatpickr = report.fields.filter((f) => f.driver === 'flatpickr');
  expect(flatpickr.map((f) => [f.key, f.outcome, f.value])).toEqual([
    ['fp', 'generic', '1990-04-05'],
    ['fpAlt', 'generic', 'April 5, 1990'],
  ]);
  // The MAIN-world call cleans up the mark it used to find the input.
  expect(await page.locator('[data-fake-filler-main-world]').count()).toBe(0);
});
