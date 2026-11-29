/**
 * DOM primitives the fill drivers are built from: narrowing against the
 * element's own window, native value writes, user-like event sequences, and
 * waits. Everything here runs in the content script's ISOLATED world, so every
 * event it dispatches is untrusted.
 */

export type FrameWindow = Window & typeof globalThis;

export function viewOf(node: Node): FrameWindow | null {
  return node.ownerDocument?.defaultView ?? null;
}

// Narrowing goes through the element's own window: an element from another
// frame is not an instance of this frame's constructors.

export function isElement(node: Node): node is Element {
  const view = viewOf(node);
  return view !== null && node instanceof view.Element;
}

export function isHTMLElement(node: Node): node is HTMLElement {
  const view = viewOf(node);
  return view !== null && node instanceof view.HTMLElement;
}

export function isInput(node: Node): node is HTMLInputElement {
  const view = viewOf(node);
  return view !== null && node instanceof view.HTMLInputElement;
}

export function isTextArea(node: Node): node is HTMLTextAreaElement {
  const view = viewOf(node);
  return view !== null && node instanceof view.HTMLTextAreaElement;
}

export function isSelect(node: Node): node is HTMLSelectElement {
  const view = viewOf(node);
  return view !== null && node instanceof view.HTMLSelectElement;
}

/** The document or shadow root `el` lives in. */
export function rootNodeOf(el: Element): Document | ShadowRoot {
  const root = el.getRootNode();
  const view = viewOf(el);
  if (view !== null && (root instanceof view.Document || root instanceof view.ShadowRoot))
    return root;
  return el.ownerDocument;
}

/** Element with `id` in `el`'s tree scope, falling back to its document. */
export function byIdNear(el: Element, id: string): HTMLElement | null {
  const selector = `#${CSS.escape(id)}`;
  return queryHTML(rootNodeOf(el), selector) ?? queryHTML(el.ownerDocument, selector);
}

/** Closest ancestor (or self) matching `selector`, as an HTMLElement. */
export function closestHTML(el: Element, selector: string): HTMLElement | null {
  const hit = el.closest(selector);
  return hit !== null && isHTMLElement(hit) ? hit : null;
}

/** All descendants of `root` matching `selector` that are HTMLElements. */
export function queryAllHTML(root: ParentNode, selector: string): HTMLElement[] {
  return Array.from(root.querySelectorAll(selector)).filter(isHTMLElement);
}

export function queryHTML(root: ParentNode, selector: string): HTMLElement | null {
  const hit = root.querySelector(selector);
  return hit !== null && isHTMLElement(hit) ? hit : null;
}

/** Whitespace-collapsed text content. */
export function textOf(node: Node | null | undefined): string {
  // A comment's textContent is its markup note, never text a user reads.
  if (node?.nodeType === Node.COMMENT_NODE) return '';
  return node?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

/** Case- and whitespace-insensitive form used to compare option labels. */
export function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim().toLowerCase();
}

export function isVisible(el: Element): boolean {
  return el.checkVisibility();
}

// ---------------------------------------------------------------- value writes

/**
 * Write through the prototype's `value` setter, bypassing any own-property
 * setter a framework installed on the element to track its value (React).
 */
export function setNativeValue(el: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  const view = viewOf(el);
  if (view === null) return;
  const proto = isTextArea(el)
    ? view.HTMLTextAreaElement.prototype
    : view.HTMLInputElement.prototype;
  Reflect.set(proto, 'value', value, el);
}

export function dispatchInput(el: Element, data: string | null, inputType = 'insertText'): void {
  el.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType, data }));
}

export function dispatchChange(el: Element): void {
  el.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
}

function hasFocus(el: HTMLElement): boolean {
  const root = el.getRootNode();
  return 'activeElement' in root && root.activeElement === el;
}

/**
 * Focus like a user would. Falls back to synthetic focus events where real
 * focus does not take (e.g. a frame without focus).
 */
export function focus(el: HTMLElement): void {
  el.focus({ preventScroll: true });
  if (hasFocus(el)) return;
  el.dispatchEvent(new FocusEvent('focus', { composed: true }));
  el.dispatchEvent(new FocusEvent('focusin', { bubbles: true, composed: true }));
}

export function blur(el: HTMLElement): void {
  if (hasFocus(el)) {
    el.blur();
    return;
  }
  el.dispatchEvent(new FocusEvent('blur', { composed: true }));
  el.dispatchEvent(new FocusEvent('focusout', { bubbles: true, composed: true }));
}

type KeyEventType = 'keydown' | 'keypress' | 'keyup';

/** Dispatch one keyboard event; `false` when the page cancelled it. */
export function key(el: Element, keyName: string, type: KeyEventType = 'keydown'): boolean {
  const code = keyName.length === 1 ? keyCodeOf(keyName) : keyName;
  return el.dispatchEvent(
    new KeyboardEvent(type, {
      key: keyName,
      code,
      // Older libraries (Tom Select) still switch on the legacy key code.
      // eslint-disable-next-line @typescript-eslint/no-deprecated -- read by those libraries
      keyCode: LEGACY_KEY_CODES[keyName] ?? 0,
      bubbles: true,
      composed: true,
      cancelable: true,
    }),
  );
}

/**
 * Legacy key codes, only for deleting keys: jQuery date pickers act on a
 * keyCode-13 Enter (picking their highlighted day), which the date commit must
 * not trigger.
 */
const LEGACY_KEY_CODES: Readonly<Record<string, number>> = {
  Backspace: 8,
  Delete: 46,
};

function keyCodeOf(char: string): string {
  if (/^\d$/.test(char)) return `Digit${char}`;
  if (/^[a-z]$/i.test(char)) return `Key${char.toUpperCase()}`;
  return '';
}

/** Close whatever popup `el` (or the focused element) opened. */
export function escape(el: HTMLElement): void {
  const active = el.ownerDocument.activeElement;
  if (active !== null && active !== el && active !== el.ownerDocument.body) key(active, 'Escape');
  key(el, 'Escape');
}

/** One full key press: keydown, keypress, keyup. */
export function pressKey(el: Element, keyName: string): void {
  key(el, keyName, 'keydown');
  key(el, keyName, 'keypress');
  key(el, keyName, 'keyup');
}

/**
 * Press Enter on a date-text widget that only commits typed text on it,
 * with form submission suppressed for the duration: a `submit` from that
 * press is cancelled at the window, so the form never submits and handlers
 * on the form and below never see it. Never use it on a
 * plain field — the engine never submits.
 */
export function commitWithEnter(el: HTMLElement): void {
  const view = viewOf(el);
  const suppress = (event: Event): void => {
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  view?.addEventListener('submit', suppress, true);
  try {
    pressKey(el, 'Enter');
  } finally {
    view?.removeEventListener('submit', suppress, true);
  }
}

/**
 * The whole pointer sequence of a left click. Libraries open on different
 * events (MUI/antd/Vuetify on mousedown, Element Plus/mat-select on click), so
 * every one of them is sent.
 */
export function pointerClick(el: Element): void {
  const rect = el.getBoundingClientRect();
  const base = {
    bubbles: true,
    composed: true,
    cancelable: true,
    button: 0,
    clientX: rect.x + rect.width / 2,
    clientY: rect.y + rect.height / 2,
  };
  const pointer = { ...base, pointerType: 'mouse', isPrimary: true, pointerId: 1 };
  el.dispatchEvent(new PointerEvent('pointerdown', { ...pointer, buttons: 1 }));
  el.dispatchEvent(new MouseEvent('mousedown', { ...base, buttons: 1 }));
  el.dispatchEvent(new PointerEvent('pointerup', pointer));
  el.dispatchEvent(new MouseEvent('mouseup', base));
  el.dispatchEvent(new MouseEvent('click', base));
}

// ---------------------------------------------------------------- waits

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Longest a single animation frame is waited for; rAF stalls in hidden tabs. */
const FRAME_CAP_MS = 50;

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, FRAME_CAP_MS);
    requestAnimationFrame(() => {
      clearTimeout(timer);
      resolve();
    });
  });
}

/** Let the page's framework re-render after a write: two animation frames. */
export async function settle(): Promise<void> {
  await nextFrame();
  await nextFrame();
}

const POLL_INTERVAL_MS = 25;

/**
 * Poll `probe` until it returns a value other than `undefined`, or give up
 * after `timeoutMs` and return `undefined`.
 */
export async function waitFor<T>(
  probe: () => T | undefined,
  timeoutMs: number,
): Promise<T | undefined> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const hit = probe();
    if (hit !== undefined) return hit;
    if (Date.now() >= deadline) return undefined;
    await sleep(POLL_INTERVAL_MS);
  }
}
