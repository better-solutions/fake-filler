/**
 * Stand-in values until the person record lands: what each kind of field
 * wants, derived from the control's own type and constraints so the browser
 * accepts it. `text` is the placeholder the service worker sent.
 */

const PLACEHOLDER_DATE = '1990-04-05';
const PLACEHOLDER_NUMBER = 42;

export function placeholderFor(el: HTMLInputElement | HTMLTextAreaElement, text: string): string {
  if (el.tagName === 'TEXTAREA') return text;
  switch (el.type) {
    case 'email':
      return 'lorem.ipsum@example.com';
    case 'tel':
      return '555-0100';
    case 'url':
      return 'https://example.com/';
    case 'number':
    case 'range':
      return String(numberWithin(el));
    case 'date':
      return PLACEHOLDER_DATE;
    case 'datetime-local':
      return `${PLACEHOLDER_DATE}T09:30`;
    case 'month':
      return PLACEHOLDER_DATE.slice(0, 7);
    case 'week':
      return '1990-W14';
    case 'time':
      return '09:30';
    case 'color':
      return '#336699';
    default:
      return text;
  }
}

/** A number inside the control's min/max; a range defaults to 0–100 like the browser. */
function numberWithin(el: HTMLInputElement | HTMLTextAreaElement): number {
  const isRange = el.type === 'range';
  const min = parseBound(el.getAttribute('min')) ?? (isRange ? 0 : undefined);
  const max = parseBound(el.getAttribute('max')) ?? (isRange ? 100 : undefined);
  if (min !== undefined && max !== undefined) {
    return isRange ? Math.round((min + max) / 2) : clamp(PLACEHOLDER_NUMBER, min, max);
  }
  if (min !== undefined) return Math.max(PLACEHOLDER_NUMBER, min);
  if (max !== undefined) return Math.min(PLACEHOLDER_NUMBER, max);
  return PLACEHOLDER_NUMBER;
}

function parseBound(raw: string | null): number | undefined {
  if (raw === null || raw.trim() === '') return undefined;
  const value = Number(raw);
  return Number.isFinite(value) ? value : undefined;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
