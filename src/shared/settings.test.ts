import * as v from 'valibot';
import { describe, expect, it, vi } from 'vitest';
import {
  CONFIG_KEY,
  defaultConfig,
  loadConfig,
  updateConfig,
  type ConfigArea,
  originOf,
  readConfig,
  requestedLocale,
  SCHEMA_VERSION,
  withSiteLocale,
  withSetting,
  safePhonesOf,
  type Migrations,
} from './settings';

describe('readConfig', () => {
  it('gives the defaults when nothing is stored yet, without logging', () => {
    const log = vi.fn();
    expect(readConfig(undefined, log)).toEqual({
      schemaVersion: SCHEMA_VERSION,
      personal: { rules: [], overrides: [], settings: {} },
      team: null,
      disabledTeamRuleIds: [],
    });
    expect(log).not.toHaveBeenCalled();
  });

  it('keeps a valid stored config', () => {
    const stored = {
      schemaVersion: SCHEMA_VERSION,
      personal: {
        rules: [],
        overrides: [],
        settings: {
          defaultLocale: 'ja',
          safePhones: true,
          siteLocales: { 'https://shop.example': 'en' },
        },
      },
      team: null,
      disabledTeamRuleIds: [],
    };
    const log = vi.fn();
    expect(readConfig(stored, log)).toEqual(stored);
    expect(log).not.toHaveBeenCalled();
  });

  it.each([
    ['not an object', 'garbage'],
    ['an unknown locale', withSettings({ defaultLocale: 'fr' })],
    ['a site locale that is not a locale', withSettings({ siteLocales: { 'https://a.test': 1 } })],
    ['a non-boolean safePhones', withSettings({ safePhones: 'yes' })],
    ['no schemaVersion', { personal: defaultConfig().personal }],
  ])('falls back to the defaults and logs when the stored value has %s', (_, stored) => {
    const log = vi.fn();
    expect(readConfig(stored, log)).toEqual(defaultConfig());
    expect(log).toHaveBeenCalledOnce();
  });
});

describe('readConfig migrations', () => {
  // Two made-up past shapes: a flat settings object, then one with a nested `settings` key.
  const flat = {
    schemaVersion: SCHEMA_VERSION - 2,
    defaultLocale: 'ja',
    sites: { 'https://a.test': 'en' },
  };
  const migrations: Migrations = {
    [SCHEMA_VERSION - 2]: (old) => {
      const { defaultLocale, sites } = v.parse(
        v.object({ defaultLocale: v.string(), sites: v.record(v.string(), v.string()) }),
        old,
      );
      return { schemaVersion: SCHEMA_VERSION - 1, settings: { defaultLocale, siteLocales: sites } };
    },
    [SCHEMA_VERSION - 1]: (old) => {
      const { settings } = v.parse(v.object({ settings: v.unknown() }), old);
      return { ...defaultConfig(), personal: { rules: [], overrides: [], settings } };
    },
  };

  it('runs every step from the stored version up to the current one', () => {
    const log = vi.fn();
    expect(readConfig(flat, log, migrations).personal.settings).toEqual({
      defaultLocale: 'ja',
      siteLocales: { 'https://a.test': 'en' },
    });
    expect(log).not.toHaveBeenCalled();
  });

  it('starts from the stored version, skipping older steps', () => {
    const stored = { schemaVersion: SCHEMA_VERSION - 1, settings: { safePhones: true } };
    expect(readConfig(stored, vi.fn(), migrations).personal.settings).toEqual({ safePhones: true });
  });

  it.each([
    ['is newer than this build', { ...defaultConfig(), schemaVersion: SCHEMA_VERSION + 1 }, {}],
    ['has no migration step', flat, { [SCHEMA_VERSION - 1]: migrations[SCHEMA_VERSION - 1] }],
    ['makes a step throw', { ...flat, sites: 'oops' }, migrations],
    ['migrates into an invalid shape', flat, { ...migrations, [SCHEMA_VERSION - 1]: () => ({}) }],
  ])('falls back to the defaults and logs when the stored version %s', (_, stored, chain) => {
    const log = vi.fn();
    expect(readConfig(stored, log, chain)).toEqual(defaultConfig());
    expect(log).toHaveBeenCalledOnce();
  });
});

function withSettings(settings: Record<string, unknown>): unknown {
  const config = defaultConfig();
  return { ...config, personal: { ...config.personal, settings } };
}

describe('requestedLocale', () => {
  const settings = {
    defaultLocale: 'ja',
    siteLocales: { 'https://shop.example': 'en', 'http://localhost:3000': 'ja' },
  } as const;

  it('uses the site setting for that exact origin', () => {
    expect(requestedLocale(settings, 'https://shop.example')).toBe('en');
    expect(requestedLocale(settings, 'http://localhost:3000')).toBe('ja');
  });

  it('falls back to the personal default for any other origin, port included', () => {
    expect(requestedLocale({ ...settings, defaultLocale: 'en' }, 'http://localhost:3001')).toBe(
      'en',
    );
    expect(requestedLocale(settings, 'https://other.example')).toBe('ja');
  });

  it('falls back to EN when nothing is set, or the page has no origin', () => {
    expect(requestedLocale({}, 'https://shop.example')).toBe('en');
    expect(requestedLocale({ siteLocales: { null: 'ja' } }, undefined)).toBe('en');
  });
});

describe('originOf', () => {
  it('keys a page by scheme, host and port only', () => {
    expect(originOf('https://shop.example/cart?x=1#top')).toBe('https://shop.example');
    expect(originOf('http://app.localhost:5173/signup.html')).toBe('http://app.localhost:5173');
  });

  it('gives no origin for pages without one', () => {
    expect(originOf('about:blank')).toBeUndefined();
    expect(originOf('data:text/html,hi')).toBeUndefined();
    expect(originOf('not a url')).toBeUndefined();
    expect(originOf(undefined)).toBeUndefined();
  });
});

describe('withSiteLocale', () => {
  it('saves a locale for one origin, keeping the rest of the config', () => {
    const config = withSettings({ safePhones: true, siteLocales: { 'https://a.test': 'en' } });
    const saved = withSiteLocale(readConfig(config, vi.fn()), 'https://b.test', 'ja');
    expect(saved.personal.settings).toEqual({
      safePhones: true,
      siteLocales: { 'https://a.test': 'en', 'https://b.test': 'ja' },
    });
  });

  it('a reset removes only that origin, so it inherits the default again', () => {
    const config = readConfig(
      withSettings({
        defaultLocale: 'ja',
        siteLocales: { 'https://a.test': 'en', 'https://b.test': 'en' },
      }),
      vi.fn(),
    );
    const reset = withSiteLocale(config, 'https://a.test', undefined);
    expect(reset.personal.settings.siteLocales).toEqual({ 'https://b.test': 'en' });
    expect(requestedLocale(reset.personal.settings, 'https://a.test')).toBe('ja');
  });

  it('does not change the config it was given', () => {
    const config = defaultConfig();
    withSiteLocale(config, 'https://a.test', 'ja');
    expect(config).toEqual(defaultConfig());
  });
});

describe('config storage', () => {
  function memoryArea(initial: Record<string, unknown> = {}): ConfigArea & {
    items: Record<string, unknown>;
  } {
    const items = { ...initial };
    return {
      items,
      get: (key) => Promise.resolve(key in items ? { [key]: items[key] } : {}),
      set: (next) => {
        Object.assign(items, next);
        return Promise.resolve();
      },
    };
  }

  it('an update is there on the next load, as after a restart', async () => {
    const area = memoryArea();
    await updateConfig(area, (config) => withSiteLocale(config, 'https://a.test', 'ja'), vi.fn());
    const loaded = await loadConfig(area, vi.fn());
    expect(requestedLocale(loaded.personal.settings, 'https://a.test')).toBe('ja');
    expect(area.items[CONFIG_KEY]).toMatchObject({ schemaVersion: SCHEMA_VERSION });
  });

  it('an update over unreadable storage starts from the defaults', async () => {
    const area = memoryArea({ [CONFIG_KEY]: 'garbage' });
    const log = vi.fn();
    const saved = await updateConfig(
      area,
      (config) => withSiteLocale(config, 'https://a.test', 'en'),
      log,
    );
    expect(saved).toEqual(withSiteLocale(defaultConfig(), 'https://a.test', 'en'));
    expect(log).toHaveBeenCalledOnce();
    expect(await loadConfig(area, vi.fn())).toEqual(saved);
  });

  it('refuses to overwrite settings saved by a newer version', async () => {
    const newer = { ...defaultConfig(), schemaVersion: SCHEMA_VERSION + 1, extra: 'keep me' };
    const area = memoryArea({ [CONFIG_KEY]: newer });
    await expect(
      updateConfig(area, (config) => withSiteLocale(config, 'https://a.test', 'ja'), vi.fn()),
    ).rejects.toThrow(/newer version/);
    expect(area.items[CONFIG_KEY]).toEqual(newer);
  });
});

describe('withSetting', () => {
  it('saves a global setting, keeping the others', () => {
    const config = readConfig(withSettings({ siteLocales: { 'https://a.test': 'ja' } }), vi.fn());
    const saved = withSetting(withSetting(config, 'defaultLocale', 'ja'), 'safePhones', true);
    expect(saved.personal.settings).toEqual({
      defaultLocale: 'ja',
      safePhones: true,
      siteLocales: { 'https://a.test': 'ja' },
    });
  });

  it('a reset removes the key, so it inherits the default again', () => {
    const config = readConfig(withSettings({ defaultLocale: 'ja', safePhones: true }), vi.fn());
    const reset = withSetting(
      withSetting(config, 'defaultLocale', undefined),
      'safePhones',
      undefined,
    );
    expect(reset.personal.settings).toEqual({});
    expect(requestedLocale(reset.personal.settings, undefined)).toBe('en');
    expect(safePhonesOf(reset.personal.settings)).toBe(false);
  });
});
