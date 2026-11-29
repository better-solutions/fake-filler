import type { Worker } from '@playwright/test';
import type { TestFillOptions, TestMenuClick } from '../../src/background/test-hook';
import type { PersonRecord } from '../../src/shared/record';
import type { FillReport } from '../../src/shared/report';
import { parseTabSession } from '../../src/shared/session';

/** Every e2e fill pins the record: the same seed and "today" give the same person. */
export const PINNED = { seed: 20261128, now: Date.UTC(2026, 10, 28) };

export async function tabIdOf(serviceWorker: Worker, url: string): Promise<number> {
  const tabId = await serviceWorker.evaluate(async (pageUrl) => {
    const tabs = await chrome.tabs.query({ url: pageUrl });
    return tabs[0]?.id;
  }, url);
  if (tabId === undefined) throw new Error(`No tab found for ${url}`);
  return tabId;
}

/** Run a manifest command through the SW's own handler, as the shortcut would. */
export async function runCommand(
  serviceWorker: Worker,
  command: string,
  tabId: number,
  options: Partial<TestFillOptions> = {},
): Promise<FillReport | undefined> {
  return serviceWorker.evaluate(
    async ([name, id, pinned]) => {
      const hook = globalThis.__fakeFillerTest;
      if (hook === undefined) throw new Error('Test hook missing: build with --mode e2e');
      return hook.command(name, id, pinned);
    },
    [command, tabId, { ...PINNED, ...options }] as const,
  );
}

/** Click a context menu item through the SW's own handler, as Chrome would. */
export async function clickMenu(
  serviceWorker: Worker,
  click: TestMenuClick,
  tabId: number,
  options: Partial<TestFillOptions> = {},
): Promise<FillReport | undefined> {
  return serviceWorker.evaluate(
    async ([info, id, pinned]) => {
      const hook = globalThis.__fakeFillerTest;
      if (hook === undefined) throw new Error('Test hook missing: build with --mode e2e');
      return hook.menuClick(info, id, pinned);
    },
    [click, tabId, { ...PINNED, ...options }] as const,
  );
}

export async function storedRecord(serviceWorker: Worker, tabId: number): Promise<PersonRecord> {
  const stored = await serviceWorker.evaluate(async (id) => {
    const key = `tab:${String(id)}`;
    return (await chrome.storage.session.get(key))[key];
  }, tabId);
  const session = parseTabSession(stored);
  if (session === undefined) throw new Error(`No session stored for tab ${String(tabId)}`);
  return session.record;
}

export interface BadgeState {
  text: string;
  /** RGBA, as `action.getBadgeBackgroundColor` returns it. */
  color: number[];
}

export async function badgeOf(serviceWorker: Worker, tabId: number): Promise<BadgeState> {
  return serviceWorker.evaluate(async (id) => {
    const [text, color] = await Promise.all([
      chrome.action.getBadgeText({ tabId: id }),
      chrome.action.getBadgeBackgroundColor({ tabId: id }),
    ]);
    return { text, color };
  }, tabId);
}

export function required<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`Expected ${what}`);
  return value;
}
