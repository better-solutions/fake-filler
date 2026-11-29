import { browser } from 'wxt/browser';
import { badgeOf, RESTRICTED_BADGE_TEXT, type BadgeColor } from '../shared/actions';
import type { FieldResult } from '../shared/report';

const BADGE_HEX: Record<BadgeColor, string> = {
  green: '#16a34a',
  amber: '#d97706',
  red: '#dc2626',
};
const RESTRICTED_HEX = '#64748b';

/** Show how the tab's last fill went: fill count, coloured by the worst outcome. */
export async function showFillBadge(
  tabId: number,
  fields: readonly Pick<FieldResult, 'outcome'>[],
): Promise<void> {
  const { text, color } = badgeOf(fields);
  await setBadge(tabId, text, BADGE_HEX[color]);
}

/** "–": the tab shows a page the extension may not fill. */
export async function showRestrictedBadge(tabId: number): Promise<void> {
  await setBadge(tabId, RESTRICTED_BADGE_TEXT, RESTRICTED_HEX);
}

export async function clearBadge(tabId: number): Promise<void> {
  await browser.action.setBadgeText({ tabId, text: '' });
}

async function setBadge(tabId: number, text: string, color: string): Promise<void> {
  await Promise.all([
    browser.action.setBadgeText({ tabId, text }),
    browser.action.setBadgeBackgroundColor({ tabId, color }),
  ]);
}
