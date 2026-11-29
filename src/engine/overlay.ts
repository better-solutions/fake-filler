import type { FieldOutcome } from '../shared/report';

export type OutlineColor = 'green' | 'amber' | 'red';

/** Skipped fields are left alone, so they get no outline. */
const COLOR_OF: Record<FieldOutcome, OutlineColor | undefined> = {
  filled: 'green',
  adjusted: 'green',
  invalid: 'amber',
  generic: 'amber',
  failed: 'red',
  skipped: undefined,
};

/** Outcomes the user should look at: outlined until the next click or Esc. */
const STICKY: ReadonlySet<FieldOutcome> = new Set(['failed', 'generic']);

const RGB: Record<OutlineColor, string> = {
  green: '22 163 74',
  amber: '217 119 6',
  red: '220 38 38',
};

/**
 * Deliberate exception to the Tailwind-only rule: this runs on third-party
 * pages inside a closed shadow root that Tailwind cannot reach, and box
 * positions are runtime pixel values. Do not copy this into extension pages.
 *
 * The overlay's own stylesheet, adopted by its closed shadow root: the
 * page's styles never reach it and it never reaches the page.
 */
const SHEET = `
:host { all: initial; position: absolute; top: 0; left: 0; z-index: 2147483647; pointer-events: none; }
.box { position: absolute; box-sizing: border-box; border-radius: 3px; border: 2px solid; }
${Object.entries(RGB)
  .map(
    ([color, rgb]) =>
      `.${color} { border-color: rgb(${rgb}); background: rgb(${rgb} / 0.08); box-shadow: 0 0 0 2px rgb(${rgb} / 0.25); }`,
  )
  .join('\n')}
`;

export const OVERLAY_TAG = 'fake-filler-overlay';

/** How long good outlines stay before they fade. */
const FADE_MS = 2000;

export interface Outlined {
  el: Element;
  outcome: FieldOutcome;
}

export interface OutlineOverlay {
  /** The element hosting the closed shadow root. */
  host: HTMLElement;
  /** The colour of every outline still shown, in the order drawn. */
  colors: () => OutlineColor[];
  remove: () => void;
}

const current = new WeakMap<Document, OutlineOverlay>();

/**
 * Outline each field by how its fill came out. Good outlines fade after
 * about 2 s; failed and generic ones stay until the next click or Esc. A new
 * fill replaces the outlines of the last one.
 */
export function showOutlines(
  doc: Document,
  fields: readonly Outlined[],
  { fadeMs = FADE_MS }: { fadeMs?: number } = {},
): OutlineOverlay {
  current.get(doc)?.remove();
  const view = doc.defaultView;
  const host = doc.createElement(OVERLAY_TAG);
  const shadow = host.attachShadow({ mode: 'closed' });
  if (view !== null) {
    const sheet = new view.CSSStyleSheet();
    sheet.replaceSync(SHEET);
    shadow.adoptedStyleSheets = [sheet];
  }

  const shown = new Map<HTMLElement, OutlineColor>();
  const scrollX = view?.scrollX ?? 0;
  const scrollY = view?.scrollY ?? 0;
  const fading: HTMLElement[] = [];
  for (const { el, outcome } of fields) {
    const color = COLOR_OF[outcome];
    if (color === undefined) continue;
    const rect = el.getBoundingClientRect();
    const box = doc.createElement('div');
    box.className = `box ${color}`;
    // Page coordinates: the host sits at the document's origin and scrolls with it.
    box.style.setProperty('left', `${String(rect.left + scrollX - 3)}px`);
    box.style.setProperty('top', `${String(rect.top + scrollY - 3)}px`);
    box.style.setProperty('width', `${String(rect.width + 6)}px`);
    box.style.setProperty('height', `${String(rect.height + 6)}px`);
    shadow.append(box);
    shown.set(box, color);
    if (!STICKY.has(outcome)) fading.push(box);
  }

  const removeBox = (box: HTMLElement): void => {
    box.remove();
    shown.delete(box);
    if (shown.size === 0) overlay.remove();
  };
  const onPointer = (): void => {
    overlay.remove();
  };
  const onKey = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') overlay.remove();
  };
  let removed = false;
  const overlay: OutlineOverlay = {
    host,
    colors: () => Array.from(shown.values()),
    remove: () => {
      if (removed) return;
      removed = true;
      host.remove();
      shown.clear();
      doc.removeEventListener('pointerdown', onPointer, true);
      doc.removeEventListener('keydown', onKey, true);
      if (current.get(doc) === overlay) current.delete(doc);
    },
  };

  doc.addEventListener('pointerdown', onPointer, true);
  doc.addEventListener('keydown', onKey, true);
  current.set(doc, overlay);
  if (shown.size === 0) overlay.remove();
  else doc.documentElement.append(host);

  for (const box of fading) {
    void fadeOut(box, fadeMs).then(() => {
      if (!removed) removeBox(box);
    });
  }
  return overlay;
}

/** Wait, then fade the box out; resolves when it is invisible. */
function fadeOut(box: HTMLElement, delayMs: number): Promise<void> {
  const animation = box.animate([{ opacity: 1 }, { opacity: 0 }], {
    delay: delayMs,
    duration: delayMs / 4,
    fill: 'forwards',
  });
  return animation.finished.then(
    () => undefined,
    // Cancelled because the overlay went away first.
    () => undefined,
  );
}
