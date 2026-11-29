import { describe, expect, it } from 'vitest';
import {
  actionOfCommand,
  actionOfMenuItem,
  badgeOf,
  COMMANDS,
  isRestrictedUrl,
  MENU,
  MENU_ITEMS,
  reusesRecord,
} from './actions';
import type { FieldResult } from './report';

function field(outcome: FieldResult['outcome']): FieldResult {
  return {
    key: outcome,
    label: '',
    value: '',
    outcome,
    driver: 'text',
    fieldType: 'generic',
    decidedBy: 'generic',
  };
}

describe('commands', () => {
  it('maps each manifest command to a fill action', () => {
    expect(actionOfCommand(COMMANDS.fillPage)).toEqual({ scope: 'page' });
    expect(actionOfCommand(COMMANDS.fillPageSamePerson)).toEqual({
      scope: 'page',
      samePerson: true,
    });
    expect(actionOfCommand(COMMANDS.fillPageAsJa)).toEqual({ scope: 'page', fillAs: 'ja' });
    expect(actionOfCommand(COMMANDS.fillPageAsEn)).toEqual({ scope: 'page', fillAs: 'en' });
    expect(actionOfCommand('something-else')).toBeUndefined();
  });
});

describe('context menu', () => {
  it('lists form, field, page, a separator, then the locale fills', () => {
    expect(MENU.map((item) => item.title ?? '—')).toEqual([
      'Fill this form',
      'Fill this field',
      'Fill page',
      '—',
      'Fill page as JA',
      'Fill page as EN',
    ]);
  });

  it('maps each item to an action in the clicked frame', () => {
    expect(actionOfMenuItem(MENU_ITEMS.fillForm, 3)).toEqual({ scope: 'form', frameId: 3 });
    expect(actionOfMenuItem(MENU_ITEMS.fillField, 3)).toEqual({ scope: 'field', frameId: 3 });
    expect(actionOfMenuItem(MENU_ITEMS.fillPage, 3)).toEqual({ scope: 'page' });
    expect(actionOfMenuItem(MENU_ITEMS.fillPageAsJa, 0)).toEqual({ scope: 'page', fillAs: 'ja' });
    expect(actionOfMenuItem(MENU_ITEMS.fillPageAsEn, 0)).toEqual({ scope: 'page', fillAs: 'en' });
    expect(actionOfMenuItem('separator', 0)).toBeUndefined();
    expect(actionOfMenuItem(42, 0)).toBeUndefined();
  });
});

describe('record lifetime', () => {
  it('generates a new person for page and form fills', () => {
    expect(reusesRecord({ scope: 'page' })).toBe(false);
    expect(reusesRecord({ scope: 'form' })).toBe(false);
  });

  it('reuses the tab person for field and same-person fills', () => {
    expect(reusesRecord({ scope: 'field' })).toBe(true);
    expect(reusesRecord({ scope: 'page', samePerson: true })).toBe(true);
  });
});

describe('badgeOf', () => {
  it('counts filled fields, green when all went well', () => {
    expect(badgeOf([field('filled'), field('adjusted'), field('filled')])).toEqual({
      text: '3',
      color: 'green',
    });
  });

  it('is amber when a field was generic, invalid or skipped', () => {
    expect(badgeOf([field('filled'), field('generic')])).toEqual({ text: '2', color: 'amber' });
    expect(badgeOf([field('filled'), field('skipped')])).toEqual({ text: '1', color: 'amber' });
    expect(badgeOf([field('invalid')])).toEqual({ text: '1', color: 'amber' });
  });

  it('is red when any field failed', () => {
    expect(badgeOf([field('generic'), field('failed')])).toEqual({ text: '1', color: 'red' });
  });

  it('shows 0 when nothing was filled', () => {
    expect(badgeOf([])).toEqual({ text: '0', color: 'amber' });
  });
});

describe('isRestrictedUrl', () => {
  it.each([
    'chrome://extensions/',
    'chrome-extension://abc/popup.html',
    'edge://settings',
    'about:blank',
    'view-source:https://example.com/',
    'https://chromewebstore.google.com/detail/x',
    'https://chrome.google.com/webstore/detail/x',
    'https://example.com/doc.pdf',
    'file:///tmp/a.PDF?x=1',
    undefined,
    '',
  ])('restricts %s', (url) => {
    expect(isRestrictedUrl(url)).toBe(true);
  });

  it.each(['https://example.com/', 'http://app.localhost:5199/form.html', 'file:///tmp/a.html'])(
    'allows %s',
    (url) => {
      expect(isRestrictedUrl(url)).toBe(false);
    },
  );
});
