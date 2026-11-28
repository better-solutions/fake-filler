/** Helpers shared by the engine's browser-mode tests. */

export function mount(html: string): HTMLElement {
  const host = document.createElement('div');
  host.innerHTML = html;
  document.body.append(host);
  return host;
}

type Constructor<T> = abstract new (...args: never[]) => T;

/** The element matching `selector` under `root`, narrowed to `type`, or throw. */
export function el<T extends Element>(root: ParentNode, selector: string, type: Constructor<T>): T {
  const hit = root.querySelector(selector);
  if (!(hit instanceof type)) throw new Error(`no ${type.name} at ${selector}`);
  return hit;
}

/** Deterministic pick: always the first candidate. */
export const first = (): number => 0;
