import { describe, expect, it } from 'vitest';
import type { RecordOverride } from './overrides';
import type { FieldRule } from './rules';
import { defaultConfig, SCHEMA_VERSION, type StoredConfig } from './settings';
import {
  CONFIG_FORMAT,
  diffTeam,
  duplicateToPersonal,
  effectiveOverrides,
  effectiveRules,
  effectiveSettings,
  exportConfig,
  importTeam,
  isStale,
  layerOfRule,
  parseConfigFile,
  personalIdsInFile,
  removeTeam,
  settingSource,
  siteLocaleSource,
  teamLayerOf,
  withTeamItemDisabled,
  type ConfigFile,
  type TeamLayer,
} from './team';
import { TEST_JA_RECORD, TEST_RECORD } from './test-record';

const TODAY = new Date(2026, 10, 29);
const CHECKS = { samples: [TEST_RECORD, TEST_JA_RECORD], today: TODAY, selectorValid: () => true };

function rule(id: string, partial: Partial<FieldRule> = {}): FieldRule {
  return {
    id,
    name: id,
    enabled: true,
    match: { label: 'email' },
    action: { kind: 'value', template: 'x' },
    ...partial,
  };
}

function override(id: string, partial: Partial<RecordOverride> = {}): RecordOverride {
  return {
    id,
    name: id,
    enabled: true,
    key: 'email',
    template: `${id}@example.com`,
    ...partial,
  };
}

function file(partial: Partial<ConfigFile> = {}): ConfigFile {
  return {
    format: CONFIG_FORMAT,
    schemaVersion: SCHEMA_VERSION,
    name: 'Acme QA',
    exportedAt: '2026-11-20T00:00:00.000Z',
    rules: [],
    overrides: [],
    settings: {},
    ...partial,
  };
}

function layer(partial: Partial<ConfigFile> = {}): TeamLayer {
  return teamLayerOf(file(partial), 'abc123', '2026-11-21T00:00:00.000Z');
}

function withTeam(team: TeamLayer | null, partial: Partial<StoredConfig> = {}): StoredConfig {
  return { ...defaultConfig(), team, ...partial };
}

describe('parseConfigFile', () => {
  it('accepts a valid file, ignoring $schema, with a stable short hash', () => {
    const raw = { $schema: 'https://x/schema.json', ...file({ rules: [rule('r1')] }) };
    const parsed = parseConfigFile(JSON.stringify(raw), CHECKS);
    expect(parsed).toMatchObject({ ok: true, file: file({ rules: [rule('r1')] }) });
    const again = parseConfigFile(JSON.stringify(file({ rules: [rule('r1')] })), CHECKS);
    expect(parsed.ok && again.ok && parsed.hash === again.hash).toBe(true);
    expect(parsed.ok && /^[0-9a-f]{6}$/.test(parsed.hash)).toBe(true);
  });

  it('hashes key order away but not content', () => {
    const a = parseConfigFile(JSON.stringify(file()), CHECKS);
    const reordered = Object.fromEntries(Object.entries(file()).reverse());
    const b = parseConfigFile(JSON.stringify(reordered), CHECKS);
    const c = parseConfigFile(JSON.stringify(file({ name: 'Other' })), CHECKS);
    expect(a.ok && b.ok && a.hash === b.hash).toBe(true);
    expect(a.ok && c.ok && a.hash !== c.hash).toBe(true);
  });

  it('rejects non-JSON and other formats', () => {
    expect(parseConfigFile('{', CHECKS)).toEqual({ ok: false, errors: ['Not valid JSON'] });
    expect(parseConfigFile(JSON.stringify({ ...file(), format: 'x' }), CHECKS)).toMatchObject({
      ok: false,
      errors: [expect.stringContaining('Not a Form Filler config')],
    });
  });

  it('rejects a newer schemaVersion', () => {
    const raw = { ...file(), schemaVersion: SCHEMA_VERSION + 1 };
    expect(parseConfigFile(JSON.stringify(raw), CHECKS)).toEqual({
      ok: false,
      errors: ['This config needs a newer Form Filler'],
    });
  });

  it('migrates an older file up the chain', () => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { name: _name, ...rest } = file();
    const old = { ...rest, schemaVersion: SCHEMA_VERSION - 1, title: 'Old name' };
    const parsed = parseConfigFile(JSON.stringify(old), {
      ...CHECKS,
      migrations: {
        [SCHEMA_VERSION - 1]: (value) => {
          if (typeof value !== 'object' || value === null || !('title' in value)) throw new Error();
          const { title, ...others } = value;
          return { ...others, name: title, schemaVersion: SCHEMA_VERSION };
        },
      },
    });
    expect(parsed).toMatchObject({ ok: true, file: { name: 'Old name' } });
  });

  it('rejects an older file without a migration', () => {
    const raw = { ...file(), schemaVersion: SCHEMA_VERSION - 1 };
    expect(parseConfigFile(JSON.stringify(raw), { ...CHECKS, migrations: {} })).toMatchObject({
      ok: false,
    });
  });

  it('lists every error with its path, all or nothing', () => {
    const raw = file({
      rules: [
        rule('r1'),
        rule('r2', { match: { label: '/(/' } }),
        rule('r1'),
        rule('r4', { sites: ['a.test/path'] }),
      ],
      overrides: [override('o1', { template: 'nope' })],
    });
    const parsed = parseConfigFile(JSON.stringify(raw), CHECKS);
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.errors).toEqual([
      expect.stringMatching(/^rules\[1\]\.match\.label: Invalid regex/),
      'rules[2].id: duplicate id "r1"',
      expect.stringMatching(/^rules\[3\]\.sites/),
      'overrides[0].template: Renders "nope", not a valid email',
    ]);
  });

  it('reports schema errors with bracketed paths', () => {
    const raw = { ...file(), rules: [rule('r1'), { ...rule('r2'), enabled: 'yes' }] };
    const parsed = parseConfigFile(JSON.stringify(raw), CHECKS);
    expect(!parsed.ok && parsed.errors[0]).toMatch(/^rules\[1\]\.enabled: /);
  });
});

describe('diffTeam', () => {
  it('counts added, removed and changed items and settings changes', () => {
    const current = layer({
      rules: [rule('keep'), rule('gone'), rule('edit')],
      settings: { defaultLocale: 'en' },
    });
    const next = file({
      rules: [rule('keep'), rule('edit', { name: 'edited' }), rule('new')],
      overrides: [override('o1')],
      settings: { defaultLocale: 'ja', safePhones: true },
    });
    expect(diffTeam(current, next)).toEqual({
      rules: { added: ['new'], removed: ['gone'], changed: ['edited'] },
      overrides: { added: ['o1'], removed: [], changed: [] },
      settings: ['defaultLocale en→ja', 'safePhones —→true'],
    });
  });

  it('diffs against nothing on a first import, and site locales by origin', () => {
    const next = file({ settings: { siteLocales: { 'https://a.test': 'ja' } } });
    expect(diffTeam(null, next).settings).toEqual(['siteLocales https://a.test —→ja']);
  });
});

describe('personalIdsInFile', () => {
  it('names personal rules and overrides whose ids the file carries', () => {
    const config = withTeam(null, {
      personal: { rules: [rule('a'), rule('b')], overrides: [override('o')], settings: {} },
    });
    expect(
      personalIdsInFile(config, file({ rules: [rule('b')], overrides: [override('o')] })),
    ).toEqual(['b', 'o']);
  });
});

describe('importTeam / removeTeam', () => {
  it('replaces the team layer, keeps toggles of ids that stay and prunes the rest', () => {
    const config = withTeam(layer({ rules: [rule('a'), rule('b')] }), {
      disabledTeamRuleIds: ['a', 'b'],
    });
    const next = importTeam(config, layer({ rules: [rule('a'), rule('c')] }), []);
    expect(next.team?.rules.map((r) => r.id)).toEqual(['a', 'c']);
    expect(next.disabledTeamRuleIds).toEqual(['a']);
  });

  it('removes the given personal ids', () => {
    const config = withTeam(null, {
      personal: { rules: [rule('a'), rule('b')], overrides: [override('o')], settings: {} },
    });
    const next = importTeam(config, layer({ rules: [rule('a')] }), ['a', 'o']);
    expect(next.personal.rules.map((r) => r.id)).toEqual(['b']);
    expect(next.personal.overrides).toEqual([]);
  });

  it('remove clears the layer and its toggles, leaving personal items', () => {
    const config = withTeam(layer({ rules: [rule('a')] }), {
      disabledTeamRuleIds: ['a'],
      personal: { rules: [rule('mine')], overrides: [], settings: {} },
    });
    const next = removeTeam(config);
    expect(next.team).toBeNull();
    expect(next.disabledTeamRuleIds).toEqual([]);
    expect(next.personal.rules.map((r) => r.id)).toEqual(['mine']);
  });
});

describe('toggles and duplicates', () => {
  it('disables and re-enables a team item for me', () => {
    const config = withTeam(layer({ rules: [rule('a')] }));
    const off = withTeamItemDisabled(config, 'a', true);
    expect(off.disabledTeamRuleIds).toEqual(['a']);
    expect(withTeamItemDisabled(off, 'a', true).disabledTeamRuleIds).toEqual(['a']);
    expect(withTeamItemDisabled(off, 'a', false).disabledTeamRuleIds).toEqual([]);
  });

  it('duplicates a team rule into personal with a new id', () => {
    const config = withTeam(layer({ rules: [rule('a', { name: 'Team rule' })] }));
    const next = duplicateToPersonal(config, 'a', 'copy');
    expect(next.personal.rules).toEqual([rule('copy', { name: 'Team rule' })]);
  });

  it('duplicates a team override into personal overrides', () => {
    const config = withTeam(layer({ overrides: [override('o')] }));
    expect(duplicateToPersonal(config, 'o', 'copy').personal.overrides).toEqual([
      override('copy', { name: 'o', template: 'o@example.com' }),
    ]);
  });
});

describe('precedence', () => {
  const site = { sites: ['a.test'] };
  const config = withTeam(
    layer({
      rules: [
        rule('tg'),
        rule('ts', site),
        rule('off', site),
        rule('teamDisabled', { enabled: false }),
      ],
      overrides: [override('tog'), override('tos', site)],
    }),
    {
      disabledTeamRuleIds: ['off'],
      personal: {
        rules: [rule('pg'), rule('ps', site), rule('mineDisabled', { enabled: false })],
        overrides: [override('pog'), override('pos', site)],
        settings: {},
      },
    },
  );

  it('orders field rules personal site → team site → personal global → team global', () => {
    expect(effectiveRules(config, 'https://a.test').map((r) => r.id)).toEqual([
      'ps',
      'ts',
      'pg',
      'tg',
    ]);
    expect(effectiveRules(config, 'https://b.test').map((r) => r.id)).toEqual(['pg', 'tg']);
  });

  it('orders overrides the same way, tagged with their layer; disabled team ones left out', () => {
    expect(effectiveOverrides(config, 'https://a.test').map((o) => [o.id, o.layer])).toEqual([
      ['pos', 'mine'],
      ['tos', 'team'],
      ['pog', 'mine'],
      ['tog', 'team'],
    ]);
  });

  it('names the layer of a rule id, mine winning a shared id', () => {
    expect(layerOfRule(config, 'tg')).toBe('team');
    expect(layerOfRule(config, 'pg')).toBe('mine');
  });
});

describe('settings layers', () => {
  const team = layer({
    settings: { defaultLocale: 'ja', safePhones: true, siteLocales: { 'https://a.test': 'ja' } },
  });

  it('takes team defaults and seeds, the personal value winning', () => {
    const config = withTeam(team, {
      personal: {
        rules: [],
        overrides: [],
        settings: { safePhones: false, siteLocales: { 'https://b.test': 'en' } },
      },
    });
    expect(effectiveSettings(config)).toEqual({
      defaultLocale: 'ja',
      safePhones: false,
      siteLocales: { 'https://a.test': 'ja', 'https://b.test': 'en' },
    });
    expect(settingSource(config, 'defaultLocale')).toBe('team');
    expect(settingSource(config, 'safePhones')).toBe('mine');
    expect(siteLocaleSource(config, 'https://a.test')).toBe('team');
    expect(siteLocaleSource(config, 'https://b.test')).toBe('mine');
    expect(siteLocaleSource(config, 'https://c.test')).toBe('default');
  });

  it('falls back to the built-in default without a team', () => {
    expect(settingSource(defaultConfig(), 'defaultLocale')).toBe('default');
    expect(effectiveSettings(defaultConfig())).toEqual({});
  });
});

describe('isStale', () => {
  it('flags an export more than 30 days old', () => {
    const exportedAt = '2026-10-01T00:00:00.000Z';
    expect(isStale(exportedAt, new Date('2026-10-31T00:00:00.000Z'))).toBe(false);
    expect(isStale(exportedAt, new Date('2026-11-01T00:00:01.000Z'))).toBe(true);
  });
});

describe('exportConfig', () => {
  const NOW = new Date('2026-11-29T10:00:00.000Z');
  const team = layer({
    name: 'Acme QA',
    source: 'https://git.test/qa/form-filler.config.json',
    rules: [rule('t-global'), rule('t-site', { sites: ['https://a.test'] }), rule('t-off')],
    overrides: [override('t-ov')],
    settings: { defaultLocale: 'ja', siteLocales: { 'https://a.test': 'ja' } },
  });
  const config = withTeam(team, {
    personal: {
      rules: [rule('m-global'), rule('m-site', { sites: ['https://a.test'] })],
      overrides: [override('m-ov', { sites: ['https://a.test'] })],
      settings: { safePhones: false, siteLocales: { 'https://b.test': 'en' } },
    },
    disabledTeamRuleIds: ['t-off'],
  });
  const all = { team: true, mine: true, settings: true };
  /** Effective overrides without their layer, which an import turns into `team`. */
  const overridesOf = (from: StoredConfig, origin: string | undefined) =>
    effectiveOverrides(from, origin).map(({ id, key, template, sites }) => ({
      id,
      key,
      template,
      sites,
    }));

  it('flattens both layers in evaluation order, carrying name and source', () => {
    const out = exportConfig(config, all, NOW);
    expect(out.name).toBe('Acme QA');
    expect(out.source).toBe('https://git.test/qa/form-filler.config.json');
    expect(out.exportedAt).toBe(NOW.toISOString());
    expect(out.rules.map((item) => item.id)).toEqual([
      'm-site',
      't-site',
      'm-global',
      't-global',
      't-off',
    ]);
    expect(out.rules.find((item) => item.id === 't-off')?.enabled).toBe(true);
    expect(out.overrides.map((item) => item.id)).toEqual(['m-ov', 't-ov']);
    expect(out.settings).toEqual(effectiveSettings(config));
  });

  it('exports only the chosen parts', () => {
    const mine = exportConfig(config, { team: false, mine: true, settings: false }, NOW);
    expect(mine.rules.map((item) => item.id)).toEqual(['m-site', 'm-global']);
    expect(mine.settings).toEqual({});
    expect(mine.source).toBeUndefined();
    const teamOnly = exportConfig(config, { team: true, mine: false, settings: true }, NOW);
    expect(teamOnly.rules.map((item) => item.id)).toEqual(['t-site', 't-global', 't-off']);
    expect(teamOnly.settings).toEqual(team.settings);
    expect(exportConfig(config, { team: false, mine: true, settings: true }, NOW).settings).toEqual(
      config.personal.settings,
    );
  });

  it('lets the name be overridden and leaves out a team item a personal one shadows by id', () => {
    const shadow = withTeam(layer({ rules: [rule('same')] }), {
      personal: { rules: [rule('same', { name: 'mine' })], overrides: [], settings: {} },
    });
    const out = exportConfig(shadow, { ...all, name: 'Backup' }, NOW);
    expect(out.name).toBe('Backup');
    expect(out.rules).toEqual([rule('same', { name: 'mine' })]);
  });

  it('names a team-less export "My config"', () => {
    expect(exportConfig(defaultConfig(), all, NOW).name).toBe('My config');
  });

  it.each([
    ['everything', all],
    ['only mine', { team: false, mine: true, settings: true }],
  ])('round-trips %s: export → import → identical effective rules and settings', (_, parts) => {
    const before = parts.team ? config : { ...config, team: null, disabledTeamRuleIds: [] };
    const parsed = parseConfigFile(JSON.stringify(exportConfig(before, parts, NOW)), CHECKS);
    if (!parsed.ok) throw new Error(parsed.errors.join('\n'));
    const after = importTeam(
      { ...defaultConfig(), disabledTeamRuleIds: before.disabledTeamRuleIds },
      teamLayerOf(parsed.file, parsed.hash, NOW.toISOString()),
      [],
    );
    for (const origin of ['https://a.test', 'https://b.test', undefined]) {
      expect(effectiveRules(after, origin)).toEqual(effectiveRules(before, origin));
      expect(overridesOf(after, origin)).toEqual(overridesOf(before, origin));
    }
    expect(effectiveSettings(after)).toEqual(effectiveSettings(before));
  });
});
