import type { FillScope } from '../shared/actions';
import { detectFields, type Field, type FieldRoot } from './detect';
import { isElement, isInput, isSelect, isTextArea, rootNodeOf, viewOf } from './dom';
import type { InScope } from './fill-frame';
import { shadowRootOf } from './walk';

export const NO_FORM_NOTE = 'no form around the focused field; filled the page';
export const NO_FIELD_NOTE = 'no field under cursor';

/** Where a scoped fill looks for fields, which of them it touches, and what the report notes. */
export interface ResolvedScope {
  root: FieldRoot;
  inScope: InScope;
  note?: string;
}

/**
 * The element that really has focus: `activeElement`, followed down through
 * every shadow root the frame's getter opens. A right-click focuses the field under the cursor,
 * so this is the context menu's target. `undefined` when only the body has it.
 */
export function deepActiveElement(doc: Document): Element | undefined {
  let active: Element | null = doc.activeElement;
  let shadow = active === null ? null : shadowRootOf(active);
  while (shadow?.activeElement) {
    active = shadow.activeElement;
    shadow = shadowRootOf(active);
  }
  return active === null || active === doc.body || active === doc.documentElement
    ? undefined
    : active;
}

/** Parent across shadow boundaries: a shadow root's parent is its host. */
function composedParent(node: Node): Node | null {
  if (node.parentNode !== null) return node.parentNode;
  const view = viewOf(node);
  return view !== null && node instanceof view.ShadowRoot ? node.host : null;
}

function containsDeep(ancestor: Node, node: Node): boolean {
  for (let at: Node | null = node; at !== null; at = composedParent(at)) {
    if (at === ancestor) return true;
  }
  return false;
}

/** The closest `<form>` around `el`, climbing out of shadow roots through their hosts. */
function closestFormDeep(el: Element): Element | undefined {
  for (let at: Node | null = el; at !== null; at = composedParent(at)) {
    // By tag, not `instanceof`: the frame's realm may differ from the engine's.
    if (isElement(at) && at.localName === 'form') return at;
  }
  return undefined;
}

/** The form a control is associated with, by ancestry or its `form` attribute. */
function formOf(el: Element): Element | null {
  return isInput(el) || isTextArea(el) || isSelect(el) ? el.form : null;
}

/** Whether `field` is the one holding `active` (any radio of a group counts). */
function holds(field: Field, active: Element): boolean {
  if (field.target.kind === 'radio') return field.target.group.some((r) => r === active);
  return containsDeep(field.el, active);
}

/**
 * Turn a fill scope into what the engine fills in this frame:
 * - page: every field in the document;
 * - form: the fields in the closest `<form>` around the focused element,
 *   else the page (noted);
 * - field: only the field holding focus, else nothing (noted).
 */
export function resolveScope(doc: Document, scope: FillScope): ResolvedScope {
  const page: ResolvedScope = { root: doc, inScope: () => true };
  if (scope === 'page') return page;
  const active = deepActiveElement(doc);

  if (scope === 'form') {
    const form = active === undefined ? undefined : closestFormDeep(active);
    if (form === undefined) return { ...page, note: NO_FORM_NOTE };
    return {
      root: rootNodeOf(form),
      // `form` property too: a control may join a form from outside it with `form="id"`.
      inScope: (field) => containsDeep(form, field.el) || formOf(field.el) === form,
    };
  }

  const nothing: ResolvedScope = { root: doc, inScope: () => false, note: NO_FIELD_NOTE };
  if (active === undefined) return nothing;
  const root = rootNodeOf(active);
  const target = detectFields(root).find((field) => holds(field, active));
  if (target === undefined) return nothing;
  return { root, inScope: (field) => field.key === target.key };
}
