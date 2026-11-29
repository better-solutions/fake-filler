/**
 * Date formats a text date widget shows and parses. Pure: the text-date
 * driver writes with these and reads the widget's display back with them.
 */

/** A `YYYY-MM-DD` string, the form dates travel in through the engine. */
export const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Which part comes first, second and third. */
export type DateOrder = 'ymd' | 'mdy' | 'dmy';

/** A numeric date format with a four-digit year, e.g. `DD/MM/YYYY`. */
export interface DateFormat {
  order: DateOrder;
  separator: string;
  /** Day and month as two digits. */
  pad: boolean;
}

/** How a widget shows a date: numeric, or with an English month name (Pikaday's default). */
export type ShownFormat = DateFormat | 'named';

const ORDERS: readonly DateOrder[] = ['mdy', 'dmy', 'ymd'];
const SEPARATORS = ['/', '-', '.'] as const;

const TOKEN = '(y{4}|m{1,2}|d{1,2})';
const PLACEHOLDER_PATTERN = new RegExp(`${TOKEN}([/.\\- ])${TOKEN}\\2${TOKEN}`, 'i');

/** The full-date pattern a placeholder spells out (`YYYY-MM-DD`, `d/m/yyyy`…), if any. */
export function formatFromPlaceholder(placeholder: string): DateFormat | undefined {
  const match = PLACEHOLDER_PATTERN.exec(placeholder);
  if (match === null) return undefined;
  const [, a = '', separator = '', b = '', c = ''] = match;
  const tokens = [a, b, c].map((t) => t.toLowerCase());
  const order = tokens.map((t) => t.charAt(0)).join('');
  if (!isOrder(order)) return undefined;
  const pad = tokens.every((t) => t.startsWith('y') || t.length === 2);
  return { order, separator, pad };
}

function isOrder(order: string): order is DateOrder {
  return ORDERS.some((known) => known === order);
}

/** A date part: year, month, day. */
export type DatePartKey = 'y' | 'm' | 'd';

const PARTS_IN: Record<DateOrder, readonly [DatePartKey, DatePartKey, DatePartKey]> = {
  ymd: ['y', 'm', 'd'],
  mdy: ['m', 'd', 'y'],
  dmy: ['d', 'm', 'y'],
};

/** The parts of a date in the order `order` writes them. */
export function partsIn(order: DateOrder): readonly DatePartKey[] {
  return PARTS_IN[order];
}

type Parts = Record<DatePartKey, string>;

function partsOf(iso: string): Parts {
  const [y = '', m = '', d = ''] = iso.split('-');
  return { y, m, d };
}

/** `iso` (`YYYY-MM-DD`) written in `format`. */
export function renderDate(iso: string, { order, separator, pad }: DateFormat): string {
  const { y, m, d } = partsOf(iso);
  const unpad = (s: string): string => (pad ? s : String(Number(s)));
  const values = { y, m: unpad(m), d: unpad(d) };
  return partsIn(order)
    .map((part) => values[part])
    .join(separator);
}

const MONTHS = [
  'jan',
  'feb',
  'mar',
  'apr',
  'may',
  'jun',
  'jul',
  'aug',
  'sep',
  'oct',
  'nov',
  'dec',
] as const;

/** The ISO date `value` shows in `format`; `undefined` when it holds no calendar date. */
export function readDate(value: string, format: ShownFormat): string | undefined {
  return format === 'named' ? readNamed(value) : readNumeric(value, format.order);
}

function readNumeric(value: string, order: DateOrder): string | undefined {
  const groups = /^\s*(\d{1,4})[/.\- ](\d{1,2}|\d{4})[/.\- ](\d{1,4})\s*$/.exec(value);
  if (groups === null) return undefined;
  const [, a = '', b = '', c = ''] = groups;
  const at = (part: keyof Parts): string => [a, b, c][order.indexOf(part)] ?? '';
  return isoOf(at('y'), Number(at('m')), Number(at('d')));
}

function readNamed(value: string): string | undefined {
  const lower = value.toLowerCase();
  const month = MONTHS.findIndex((name) => new RegExp(`\\b${name}[a-z]*\\b`).test(lower));
  if (month === -1) return undefined;
  const year = /\b\d{4}\b/.exec(lower)?.[0];
  const day = /\b\d{1,2}\b/.exec(lower)?.[0];
  if (year === undefined || day === undefined) return undefined;
  return isoOf(year, month + 1, Number(day));
}

function isoOf(year: string, month: number, day: number): string | undefined {
  if (!/^\d{4}$/.test(year)) return undefined;
  const pad = (n: number): string => String(n).padStart(2, '0');
  const iso = `${year}-${pad(month)}-${pad(day)}`;
  const date = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso) ? iso : undefined;
}

/**
 * The probe written before the real date: 31 December of the wanted year.
 * 31 is never a month and 12 is shown as such, so a widget that keeps the
 * probe shows, unambiguously, which order it reads.
 */
export function probeDate(iso: string): string {
  return `${partsOf(iso).y}-12-31`;
}

/** The format a widget shows the probe in; `undefined` when it does not hold the probe. */
export function shownFormat(value: string, probe: string): ShownFormat | undefined {
  if (readNamed(value) === probe) return 'named';
  const groups = /^\s*(\d{1,4})([/.\- ])(\d{1,4})\2(\d{1,4})\s*$/.exec(value);
  if (groups === null) return undefined;
  const [, a = '', separator = '', b = '', c = ''] = groups;
  const order = [a, b, c]
    .map((g) => (g.length === 4 ? 'y' : Number(g) === 31 ? 'd' : Number(g) === 12 ? 'm' : '?'))
    .join('');
  if (!isOrder(order)) return undefined;
  const pad = [a, b, c].every((g) => g.length !== 1);
  const format = { order, separator, pad };
  return readNumeric(value, order) === probe ? format : undefined;
}

/**
 * Every numeric format to probe a widget with when its placeholder names
 * none: the preferred order first, each with `/`, `-` and `.`.
 */
export function probeCandidates(preferred: DateOrder): DateFormat[] {
  const orders = [preferred, ...ORDERS.filter((o) => o !== preferred)];
  return orders.flatMap((order) =>
    SEPARATORS.map((separator) => ({ order, separator, pad: true })),
  );
}
