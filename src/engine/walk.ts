/**
 * The recursive walk into shadow roots. Which roots it can see depends on the
 * getter: `el.shadowRoot` reaches open roots only (browser-mode tests, plain
 * pages); the extension injects `chrome.dom.openOrClosedShadowRoot`, which
 * reaches closed roots too.
 */

export type ShadowRootOf = (el: Element) => ShadowRoot | null;

export const openShadowRoot: ShadowRootOf = (el) => el.shadowRoot;

let shadowRootGetter: ShadowRootOf = openShadowRoot;

/** Set how the walk opens shadow roots for this frame. */
export function useShadowRoots(getter: ShadowRootOf): void {
  shadowRootGetter = getter;
}

/** `el`'s shadow root, open or (with the extension's getter) closed; `null` if it has none. */
export function shadowRootOf(el: Element): ShadowRoot | null {
  return shadowRootGetter(el);
}

/**
 * Every element under `root`, in composed order: each shadow host is
 * followed by its shadow tree, then by its light children. Nested roots are
 * walked the same way.
 */
export function deepElements(root: ParentNode): Element[] {
  const out: Element[] = [];
  for (const el of Array.from(root.querySelectorAll('*'))) {
    out.push(el);
    const shadow = shadowRootOf(el);
    if (shadow !== null) out.push(...deepElements(shadow));
  }
  return out;
}
