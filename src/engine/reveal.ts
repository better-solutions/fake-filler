import { detectFields } from './detect';

/** A short outline pulse; runs on the Web Animations API so the page's styles are left alone. */
const FLASH: Keyframe[] = [
  { outline: '3px solid rgb(14 165 233)', outlineOffset: '2px' },
  { outline: '3px solid rgb(14 165 233 / 0)', outlineOffset: '6px' },
];
const FLASH_MS = 1200;

/**
 * Scroll the field the report knows as `key` into view, focus it and flash
 * it. Keys are re-derived from the live DOM the same way the fill derived
 * them, so a page that changed since the fill may no longer have the field.
 */
export function revealField(doc: Document, key: string): boolean {
  const field = detectFields(doc).find((f) => f.key === key);
  if (field === undefined) return false;
  const { el } = field;
  el.scrollIntoView({ block: 'center', behavior: 'instant' });
  el.focus({ preventScroll: true });
  el.animate(FLASH, { duration: FLASH_MS, easing: 'ease-out' });
  return true;
}
