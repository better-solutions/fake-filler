import { afterEach, describe, expect, it } from 'vitest';
import { mountDatePickers } from '../../fixtures/libraries/date-pickers';
import { mountReactDates } from '../../fixtures/libraries/react-dates';
import { mountVueDates } from '../../fixtures/libraries/vue-dates';
import type { FieldResult } from '../shared/report';
import { fillFields } from './fill-frame';
import { flatpickrSetDateInPage, MAIN_WORLD_MARK, mainWorldVia } from './main-world';
import { el, first, mount } from './test-support';
import { fillTextDate } from './widgets/dates';

/** The SW's executeScript, run in place: browser-mode tests share the page's world. */
const inPage = mainWorldVia((mark, iso) =>
  Promise.resolve(flatpickrSetDateInPage(MAIN_WORLD_MARK, mark, iso)),
);

const WANT = '1990-04-05';

let unmount: (() => void) | undefined;

afterEach(() => {
  unmount?.();
  unmount = undefined;
  document.body.replaceChildren();
});

async function state(id: string): Promise<unknown> {
  await new Promise((resolve) => setTimeout(resolve, 50));
  return JSON.parse(document.getElementById(id)?.textContent ?? 'null');
}

function rows(results: readonly FieldResult[]): [string, string, string, string][] {
  return results.map((r) => [r.key, r.driver, r.outcome, r.value]);
}

/**
 * A stand-in widget that reads typed text in one fixed order on commit
 * (Enter, change or blur) and shows it re-rendered, or clears text it
 * cannot read — how antd and Element Plus treat typed dates.
 */
function strictDateInput(order: 'dmy' | 'mdy', placeholder = ''): HTMLInputElement {
  const host = mount(`<form><input id="strict" placeholder="${placeholder}" /></form>`);
  const input = el(host, '#strict', HTMLInputElement);
  const commit = (): void => {
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(input.value);
    const [a, b, y] = m === null ? [] : [Number(m[1]), Number(m[2]), m[3]];
    const [day, month] = order === 'dmy' ? [a, b] : [b, a];
    const valid =
      day !== undefined && month !== undefined && month >= 1 && month <= 12 && day <= 31;
    const pad = (n: number | undefined): string => String(n).padStart(2, '0');
    input.value = valid
      ? order === 'dmy'
        ? `${pad(day)}/${pad(month)}/${String(y)}`
        : `${pad(month)}/${pad(day)}/${String(y)}`
      : '';
    input.dataset.committed = input.value;
  };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') commit();
  });
  input.addEventListener('blur', commit);
  return input;
}

describe('fillTextDate', () => {
  it('probes a DD/MM widget with 31 December instead of storing a swapped date', async () => {
    const input = strictDateInput('dmy');

    const result = await fillTextDate(input, WANT, { preferred: 'mdy' });

    expect(result).toEqual({
      outcome: 'filled',
      value: '05/04/1990',
      reason: 'format found by probe: DD/MM/YYYY',
    });
    expect(input.dataset.committed).toBe('05/04/1990');
  });

  it('writes an MM/DD widget in its order on the first probe', async () => {
    const input = strictDateInput('mdy');

    const result = await fillTextDate(input, WANT, { preferred: 'mdy' });

    expect(result).toMatchObject({ outcome: 'filled', value: '04/05/1990' });
  });

  it('takes the format from the placeholder without probing', async () => {
    const input = strictDateInput('dmy', 'DD/MM/YYYY');
    const seen: string[] = [];
    input.addEventListener('input', () => seen.push(input.value));

    const result = await fillTextDate(input, WANT);

    expect(result).toEqual({
      outcome: 'filled',
      value: '05/04/1990',
      reason: 'format from placeholder',
    });
    expect(seen).toEqual(['05/04/1990']);
  });

  it('fails, leaving the input empty, when no format round-trips', async () => {
    const host = mount('<input id="never" />');
    const input = el(host, '#never', HTMLInputElement);
    input.addEventListener('blur', () => {
      input.value = '';
    });

    const result = await fillTextDate(input, WANT);

    expect(result).toEqual({
      outcome: 'failed',
      value: WANT,
      reason: 'no date format round-tripped',
    });
    expect(input.value).toBe('');
  });

  it('fails when the widget shows another date than the one written', async () => {
    const input = strictDateInput('dmy', 'DD/MM/YYYY');
    input.addEventListener('change', () => {
      input.value = '01/01/2000';
    });

    const result = await fillTextDate(input, WANT);

    expect(result).toMatchObject({ outcome: 'failed', value: '05/04/1990' });
  });

  it('refuses a value that is no ISO date', async () => {
    const input = strictDateInput('dmy');

    expect(await fillTextDate(input, 'Lorem')).toMatchObject({ outcome: 'failed' });
  });
});

describe('standalone date pickers', () => {
  it('fills each library with the wanted date, in its own format, without submitting', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    unmount = await mountDatePickers(host);

    const results = await fillFields(document, () => WANT, first, undefined, undefined, inPage);

    expect(await state('date-pickers-state')).toEqual({
      jqui: WANT,
      bsdp: WANT,
      pika: WANT,
      vanilla: WANT,
      vanillaDmy: WANT,
      fp: WANT,
      fpAlt: WANT,
    });
    expect(rows(results)).toEqual([
      ['jqui', 'jquery-ui-datepicker', 'filled', '04/05/1990'],
      ['bsdp', 'bootstrap-datepicker', 'filled', '04/05/1990'],
      ['pika', 'pikaday', 'filled', 'Thu Apr 05 1990'],
      ['vanilla', 'vanillajs-datepicker', 'filled', '04/05/1990'],
      ['vanillaDmy', 'vanillajs-datepicker', 'filled', '05/04/1990'],
      ['fp', 'flatpickr', 'filled', '1990-04-05'],
      ['fpAlt', 'flatpickr', 'filled', 'April 5, 1990'],
    ]);
    expect(results.map((r) => r.label)).toEqual([
      'jQuery UI date',
      'Bootstrap date',
      'Pikaday date',
      'Vanilla date',
      'Vanilla day first',
      'Flatpickr date',
      'Flatpickr alt date',
    ]);
    expect(document.getElementById('date-pickers-submits')?.textContent).toBe('0');
    expect(document.querySelectorAll(`[${MAIN_WORLD_MARK}]`)).toHaveLength(0);
  });

  it('fails flatpickr without MAIN-world access', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    unmount = await mountDatePickers(host);

    const results = await fillFields(document, () => WANT, first);

    expect(results.find((r) => r.key === 'fp')).toMatchObject({
      driver: 'flatpickr',
      outcome: 'failed',
      reason: 'failed: flatpickr → generic (no MAIN-world access for flatpickr)',
    });
  });
});

describe('component-library date widgets', () => {
  it('fills antd, MUI X and react-datepicker in the format each displays', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    unmount = mountReactDates(host);

    const results = await fillFields(document, () => WANT, first);

    expect(await state('react-dates-state')).toEqual({
      antd: WANT,
      antdDmy: WANT,
      mui: WANT,
      muiDmy: WANT,
      rdp: WANT,
      rdpDmy: WANT,
      submits: 0,
    });
    expect(results.map((r) => [r.key, r.label, r.driver, r.outcome, r.value, r.reason])).toEqual([
      [
        'antdDate',
        'antd date',
        'antd-date',
        'filled',
        '1990-04-05',
        'format found by probe: YYYY-MM-DD',
      ],
      [
        'antdDmy',
        'antd day first',
        'antd-date',
        'filled',
        '05/04/1990',
        'format found by probe: DD/MM/YYYY',
      ],
      [
        'muiDate',
        'MUI date',
        'mui-date',
        'filled',
        '04/05/1990',
        'format found by probe: MM/DD/YYYY',
      ],
      [
        'muiDmy',
        'MUI day first',
        'mui-date',
        'filled',
        '05/04/1990',
        'format found by probe: DD/MM/YYYY',
      ],
      [
        'rdp',
        'react-datepicker date',
        'react-datepicker',
        'filled',
        '04/05/1990',
        'format found by probe: MM/DD/YYYY',
      ],
      [
        'rdpDmy',
        'react-datepicker day first',
        'react-datepicker',
        'filled',
        '05/04/1990',
        'format from placeholder',
      ],
    ]);
  });

  it('fills Element Plus and Vuetify date inputs, leaving a date range alone', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    unmount = mountVueDates(host);

    const results = await fillFields(document, () => WANT, first);

    expect(await state('vue-dates-state')).toEqual({
      elDate: WANT,
      elDmy: WANT,
      elRange: null,
      vDate: WANT,
      submits: 0,
    });
    expect(results.map((r) => [r.key, r.driver, r.outcome, r.value])).toEqual([
      ['elDate', 'element-date', 'filled', '1990-04-05'],
      ['elDmy', 'element-date', 'filled', '05/04/1990'],
      [expect.any(String), 'date range', 'skipped', ''],
      ['vDate', 'vuetify-date', 'filled', '04/05/1990'],
    ]);
  });
});
