import * as v from 'valibot';
import type { Locale } from './locale';
import type { FieldResult } from './report';

/**
 * What one fill touches: every field on the page, the closest `<form>`
 * around the focused element (else the page), or only the focused field.
 */
export const FillScopeSchema = v.picklist(['page', 'form', 'field']);
export type FillScope = v.InferOutput<typeof FillScopeSchema>;

/** One way of starting a fill, as a command or menu item asks for it. */
export interface FillAction {
  scope: FillScope;
  /** Reuse the tab's last person record instead of generating one. */
  samePerson?: true;
  /** "Fill page as JA/EN": save this locale for the site, then fill with it. */
  fillAs?: Locale;
  /** The frame the context menu was opened in; the top frame when unset. */
  frameId?: number;
}

/** Manifest command names, shared by wxt.config.ts and the service worker. */
export const COMMANDS = {
  fillPage: 'fill-page',
  fillPageSamePerson: 'fill-page-same-person',
  fillPageAsJa: 'fill-page-as-ja',
  fillPageAsEn: 'fill-page-as-en',
} as const;

const COMMAND_ACTIONS: Record<string, FillAction> = {
  [COMMANDS.fillPage]: { scope: 'page' },
  [COMMANDS.fillPageSamePerson]: { scope: 'page', samePerson: true },
  [COMMANDS.fillPageAsJa]: { scope: 'page', fillAs: 'ja' },
  [COMMANDS.fillPageAsEn]: { scope: 'page', fillAs: 'en' },
};

export function actionOfCommand(command: string): FillAction | undefined {
  return COMMAND_ACTIONS[command];
}

/** Context menu item ids, in menu order. */
export const MENU_ITEMS = {
  fillForm: 'fill-form',
  fillField: 'fill-field',
  fillPage: 'fill-page',
  separator: 'separator',
  fillPageAsJa: 'fill-page-as-ja',
  fillPageAsEn: 'fill-page-as-en',
} as const;

/** What the context menu shows, in order; `undefined` title marks a separator. */
export const MENU: readonly { id: string; title?: string }[] = [
  { id: MENU_ITEMS.fillForm, title: 'Fill this form' },
  { id: MENU_ITEMS.fillField, title: 'Fill this field' },
  { id: MENU_ITEMS.fillPage, title: 'Fill page' },
  { id: MENU_ITEMS.separator },
  { id: MENU_ITEMS.fillPageAsJa, title: 'Fill page as JA' },
  { id: MENU_ITEMS.fillPageAsEn, title: 'Fill page as EN' },
];

/** The action a context menu click asks for; form and field fills stay in the clicked frame. */
export function actionOfMenuItem(
  menuItemId: string | number,
  frameId: number,
): FillAction | undefined {
  switch (menuItemId) {
    case MENU_ITEMS.fillForm:
      return { scope: 'form', frameId };
    case MENU_ITEMS.fillField:
      return { scope: 'field', frameId };
    case MENU_ITEMS.fillPage:
      return { scope: 'page' };
    case MENU_ITEMS.fillPageAsJa:
      return { scope: 'page', fillAs: 'ja' };
    case MENU_ITEMS.fillPageAsEn:
      return { scope: 'page', fillAs: 'en' };
    default:
      return undefined;
  }
}

/**
 * Whether a fill reuses the tab's stored person record: field and
 * same-person fills do; page and form fills always generate a new one.
 */
export function reusesRecord(action: Pick<FillAction, 'scope' | 'samePerson'>): boolean {
  return action.scope === 'field' || action.samePerson === true;
}

export type BadgeColor = 'green' | 'amber' | 'red';

export interface Badge {
  text: string;
  color: BadgeColor;
}

/** What the badge shows on a page the extension cannot fill. */
export const RESTRICTED_BADGE_TEXT = '–';

const FILLED: ReadonlySet<FieldResult['outcome']> = new Set([
  'filled',
  'adjusted',
  'invalid',
  'generic',
]);

/**
 * The toolbar badge for one fill: how many fields got a value; red when any
 * failed, amber when any is generic, invalid or skipped (or none was found),
 * else green.
 */
export function badgeOf(fields: readonly Pick<FieldResult, 'outcome'>[]): Badge {
  const count = fields.filter((f) => FILLED.has(f.outcome)).length;
  const has = (...outcomes: FieldResult['outcome'][]): boolean =>
    fields.some((f) => outcomes.includes(f.outcome));
  const color: BadgeColor = has('failed')
    ? 'red'
    : count === 0 || has('generic', 'invalid', 'skipped')
      ? 'amber'
      : 'green';
  return { text: String(count), color };
}

const WEB_STORE_PREFIXES = [
  'https://chromewebstore.google.com/',
  'https://chrome.google.com/webstore',
];

/**
 * Pages Chrome never lets an extension script: browser and extension pages,
 * the Web Store, and PDFs (shown in the built-in viewer). No URL counts too.
 */
export function isRestrictedUrl(url: string | undefined): boolean {
  if (url === undefined || url === '') return true;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return true;
  }
  if (!['http:', 'https:', 'file:'].includes(parsed.protocol)) return true;
  if (WEB_STORE_PREFIXES.some((prefix) => url.startsWith(prefix))) return true;
  return parsed.pathname.toLowerCase().endsWith('.pdf');
}
