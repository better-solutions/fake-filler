import { browser } from 'wxt/browser';
import { actionOfCommand, actionOfMenuItem, MENU, type FillAction } from '../shared/actions';
import type { FillReport } from '../shared/report';
import { TOP_FRAME_ID } from './engine';
import { runFill, type FillPins } from './fill';

/** Every way of starting a fill, minus the browser events: the e2e hook calls these too. */
export function onCommand(
  command: string,
  tabId: number,
  pins?: FillPins,
): Promise<FillReport | undefined> {
  return run(actionOfCommand(command), tabId, pins);
}

export function onMenuClick(
  { menuItemId, frameId }: { menuItemId: string | number; frameId?: number | undefined },
  tabId: number,
  pins?: FillPins,
): Promise<FillReport | undefined> {
  return run(actionOfMenuItem(menuItemId, frameId ?? TOP_FRAME_ID), tabId, pins);
}

function run(
  action: FillAction | undefined,
  tabId: number,
  pins: FillPins | undefined,
): Promise<FillReport | undefined> {
  return action === undefined ? Promise.resolve(undefined) : runFill(tabId, action, pins);
}

/** (Re)build the context menu; menus survive SW restarts, so this runs on install and update. */
export async function createMenus(): Promise<void> {
  await browser.contextMenus.removeAll();
  for (const { id, title } of MENU) {
    browser.contextMenus.create(
      title === undefined
        ? { id, type: 'separator', contexts: ['all'] }
        : { id, title, contexts: ['all'] },
    );
  }
}
