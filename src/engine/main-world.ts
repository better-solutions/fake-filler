import type { MainWorld } from './outcome';

/**
 * The one thing the engine does in a page's MAIN world: set a flatpickr
 * date through the instance's own API. The content script marks the input
 * with `MAIN_WORLD_MARK`, the SW runs `flatpickrSetDateInPage` on that frame
 * with `executeScript({ world: 'MAIN' })`, and the content script reads the
 * DOM back. Not a general MAIN-world bridge.
 */

/** The attribute that tells the MAIN-world call which element to act on. */
export const MAIN_WORLD_MARK = 'data-fake-filler-main-world';

/**
 * Runs in the page's MAIN world, serialized by `executeScript`, so it must be
 * self-contained: no imports, no outer constants. Finds the element marked
 * `mark` (through open shadow roots), takes the flatpickr instance on it or
 * on the hidden original input next to an `altInput`, and calls
 * `setDate(date, true)` so the page's `onChange` runs. Returns `'set'`, else why not.
 */
export function flatpickrSetDateInPage(attribute: string, mark: string, iso: string): string {
  const find = (root: Document | ShadowRoot): Element | null => {
    const hit = root.querySelector(`[${attribute}="${mark}"]`);
    if (hit !== null) return hit;
    for (const el of Array.from(root.querySelectorAll('*'))) {
      if (el.shadowRoot === null) continue;
      const inner = find(el.shadowRoot);
      if (inner !== null) return inner;
    }
    return null;
  };
  const el = find(document);
  if (el === null) return 'marked input not found in the page';
  const instanceOf = (node: Element | null): object | undefined => {
    const fp: unknown = node === null ? undefined : Reflect.get(node, '_flatpickr');
    return typeof fp === 'object' && fp !== null ? fp : undefined;
  };
  const fp = instanceOf(el) ?? instanceOf(el.previousElementSibling);
  const setDate: unknown = fp === undefined ? undefined : Reflect.get(fp, 'setDate');
  if (fp === undefined || typeof setDate !== 'function')
    return 'no flatpickr instance on the input';
  const [year = 0, month = 1, day = 1] = iso.split('-').map(Number);
  try {
    // A Date, not the string: the instance parses strings with its own dateFormat.
    Reflect.apply(setDate, fp, [new Date(year, month - 1, day), true]);
  } catch (error) {
    return `flatpickr setDate threw: ${String(error)}`;
  }
  return 'set';
}

/**
 * The content-script side: mark the input, have `run` execute
 * `flatpickrSetDateInPage` in the MAIN world for that mark, then unmark it.
 */
export function mainWorldVia(run: (mark: string, iso: string) => Promise<string>): MainWorld {
  return {
    async flatpickrSetDate(input, iso) {
      const mark = crypto.randomUUID();
      input.setAttribute(MAIN_WORLD_MARK, mark);
      try {
        return await run(mark, iso);
      } catch (error) {
        return `MAIN-world call failed: ${String(error)}`;
      } finally {
        input.removeAttribute(MAIN_WORLD_MARK);
      }
    },
  };
}
