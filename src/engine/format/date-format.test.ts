import { describe, expect, it } from 'vitest';
import {
  formatFromPlaceholder,
  probeCandidates,
  probeDate,
  readDate,
  renderDate,
  shownFormat,
} from './date-format';

describe('formatFromPlaceholder', () => {
  it.each([
    ['YYYY-MM-DD', { order: 'ymd', separator: '-', pad: true }],
    ['mm/dd/yyyy', { order: 'mdy', separator: '/', pad: true }],
    ['DD.MM.YYYY', { order: 'dmy', separator: '.', pad: true }],
    ['Birthday (d/m/yyyy)', { order: 'dmy', separator: '/', pad: false }],
    ['yyyy/mm/dd', { order: 'ymd', separator: '/', pad: true }],
  ])('reads %s', (placeholder, format) => {
    expect(formatFromPlaceholder(placeholder)).toEqual(format);
  });

  it.each(['', 'Select date', 'Pick a day', 'mm/yyyy', 'dd/mm/yy'])(
    'finds no full date pattern in %j',
    (placeholder) => {
      expect(formatFromPlaceholder(placeholder)).toBeUndefined();
    },
  );
});

describe('renderDate', () => {
  it('renders each order with its separator and padding', () => {
    expect(renderDate('1990-04-05', { order: 'ymd', separator: '-', pad: true })).toBe(
      '1990-04-05',
    );
    expect(renderDate('1990-04-05', { order: 'mdy', separator: '/', pad: true })).toBe(
      '04/05/1990',
    );
    expect(renderDate('1990-04-05', { order: 'dmy', separator: '.', pad: false })).toBe('5.4.1990');
  });
});

describe('readDate', () => {
  it('reads a numeric date in the given order, padded or not', () => {
    const dmy = { order: 'dmy', separator: '/', pad: true } as const;
    expect(readDate('05/04/1990', dmy)).toBe('1990-04-05');
    expect(readDate('5/4/1990', dmy)).toBe('1990-04-05');
    expect(readDate(' 05-04-1990 ', dmy)).toBe('1990-04-05');
  });

  it('rejects text that is no calendar date in that order', () => {
    const mdy = { order: 'mdy', separator: '/', pad: true } as const;
    expect(readDate('31/12/1990', mdy)).toBeUndefined();
    expect(readDate('02/30/1990', mdy)).toBeUndefined();
    expect(readDate('', mdy)).toBeUndefined();
    expect(readDate('12/31', mdy)).toBeUndefined();
  });

  it('reads a date shown with an English month name', () => {
    expect(readDate('Mon Dec 31 1990', 'named')).toBe('1990-12-31');
    expect(readDate('5 April 1990', 'named')).toBe('1990-04-05');
    expect(readDate('April 5, 1990', 'named')).toBe('1990-04-05');
    expect(readDate('1990-04-05', 'named')).toBeUndefined();
  });
});

describe('probeDate', () => {
  it('is 31 December of the wanted year, so day and month cannot be swapped', () => {
    expect(probeDate('1987-06-07')).toBe('1987-12-31');
  });
});

describe('shownFormat', () => {
  it('finds the order the widget shows the probe in', () => {
    expect(shownFormat('31/12/1990', '1990-12-31')).toEqual({
      order: 'dmy',
      separator: '/',
      pad: true,
    });
    expect(shownFormat('1990-12-31', '1990-12-31')).toEqual({
      order: 'ymd',
      separator: '-',
      pad: true,
    });
    expect(shownFormat('12.31.1990', '1990-12-31')).toEqual({
      order: 'mdy',
      separator: '.',
      pad: true,
    });
    expect(shownFormat('Mon Dec 31 1990', '1990-12-31')).toBe('named');
  });

  it('is undefined when the widget did not keep the probe', () => {
    expect(shownFormat('', '1990-12-31')).toBeUndefined();
    expect(shownFormat('31/12/1991', '1990-12-31')).toBeUndefined();
    expect(shownFormat('Mon Nov 30 1990', '1990-12-31')).toBeUndefined();
    expect(shownFormat('12/1990', '1990-12-31')).toBeUndefined();
  });
});

describe('probeCandidates', () => {
  it('tries the preferred order first, each with every separator', () => {
    const tried = probeCandidates('mdy').map((f) => `${f.order}${f.separator}`);
    expect(tried).toEqual(['mdy/', 'mdy-', 'mdy.', 'dmy/', 'dmy-', 'dmy.', 'ymd/', 'ymd-', 'ymd.']);
    expect(probeCandidates('ymd')[0]).toEqual({ order: 'ymd', separator: '/', pad: true });
  });
});
