import * as v from 'valibot';
import {
  displayOverrideName,
  RecordOverrideSchema,
  validateOverride,
  type RecordOverride,
} from './overrides';
import type { PersonRecord } from './record';
import {
  displayName,
  domSelectorValid,
  FieldRuleSchema,
  validateRule,
  type FieldRule,
  type Layer,
} from './rules';
import {
  PersonalSettingsSchema,
  SCHEMA_VERSION,
  type GlobalSettingKey,
  type Migrations,
  type PersonalSettings,
  type StoredConfig,
  type TeamLayer,
} from './settings';
import { isSiteScoped, siteItemsFor, validateSites } from './sites';

export type { TeamLayer } from './settings';
export type { Layer } from './rules';

/**
 * Team config sharing: a JSON file the team keeps in its repo, imported as a
 * read-only layer beneath the user's own rules, overrides and settings.
 */

export const CONFIG_FORMAT = 'form-filler-config';

/** Where a setting comes from; `default` is the built-in value. */
export type SettingSource = Layer | 'default';

export const ConfigFileSchema = v.object({
  format: v.literal(CONFIG_FORMAT),
  schemaVersion: v.literal(SCHEMA_VERSION),
  name: v.string(),
  source: v.optional(v.string()),
  exportedAt: v.string(),
  rules: v.array(FieldRuleSchema),
  overrides: v.array(RecordOverrideSchema),
  settings: PersonalSettingsSchema,
});
export type ConfigFile = v.InferOutput<typeof ConfigFileSchema>;

/** The file's envelope; items are checked one by one so every error is listed. */
const EnvelopeSchema = v.object({
  ...ConfigFileSchema.entries,
  rules: v.array(v.unknown()),
  overrides: v.array(v.unknown()),
});

/** File migration steps keyed by the `schemaVersion` they upgrade from; none shipped yet. */
const FILE_MIGRATIONS: Migrations = {};

export interface FileChecks {
  /** People an email override must render a valid email for. */
  samples: readonly PersonRecord[];
  today: Date;
  selectorValid?: (selector: string) => boolean;
  migrations?: Migrations;
}

export type ParsedConfigFile =
  { ok: true; file: ConfigFile; hash: string } | { ok: false; errors: string[] };

/** `rules[4].match.label` from a valibot issue path under `prefix`. */
function pathOf(prefix: string, issue: v.BaseIssue<unknown>): string {
  let path = prefix;
  for (const item of issue.path ?? []) {
    const key: unknown = item.key;
    if (typeof key === 'number') path += `[${String(key)}]`;
    else path += path === '' ? String(key) : `.${String(key)}`;
  }
  return path;
}

function issuesOf(prefix: string, issues: readonly v.BaseIssue<unknown>[]): string[] {
  return issues.map((issue) => {
    const path = pathOf(prefix, issue);
    return path === '' ? issue.message : `${path}: ${issue.message}`;
  });
}

const VersionedSchema = v.looseObject({
  format: v.literal(CONFIG_FORMAT),
  schemaVersion: v.pipe(v.number(), v.safeInteger()),
});

function migrate(
  raw: { schemaVersion: number },
  migrations: Migrations,
): { ok: true; value: unknown } | { ok: false; error: string } {
  let version = raw.schemaVersion;
  let current: unknown = raw;
  while (version < SCHEMA_VERSION) {
    const step = migrations[version];
    if (step === undefined) {
      return { ok: false, error: `Config version ${String(version)} can no longer be read` };
    }
    try {
      current = step(current);
    } catch (error) {
      return { ok: false, error: `Could not upgrade version ${String(version)}: ${String(error)}` };
    }
    version += 1;
  }
  return { ok: true, value: current };
}

/**
 * Parse a team config file, all or nothing: the schema, every save-time rule
 * and override check, and duplicate ids. Each error names its path.
 */
export function parseConfigFile(json: string, checks: FileChecks): ParsedConfigFile {
  const { samples, today, selectorValid = domSelectorValid, migrations = FILE_MIGRATIONS } = checks;
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, errors: ['Not valid JSON'] };
  }
  const versioned = v.safeParse(VersionedSchema, raw);
  if (!versioned.success) {
    return {
      ok: false,
      errors: [`Not a Form Filler config (${issuesOf('', versioned.issues).join('; ')})`],
    };
  }
  if (versioned.output.schemaVersion > SCHEMA_VERSION) {
    return { ok: false, errors: ['This config needs a newer Form Filler'] };
  }
  const migrated = migrate(versioned.output, migrations);
  if (!migrated.ok) return { ok: false, errors: [migrated.error] };

  const envelope = v.safeParse(EnvelopeSchema, migrated.value);
  if (!envelope.success) return { ok: false, errors: issuesOf('', envelope.issues) };

  const errors: string[] = [];
  const seen = new Set<string>();
  const checkId = (path: string, id: string): void => {
    if (seen.has(id)) errors.push(`${path}.id: duplicate id ${JSON.stringify(id)}`);
    seen.add(id);
  };
  const rules: FieldRule[] = [];
  envelope.output.rules.forEach((item, index) => {
    const path = `rules[${String(index)}]`;
    const parsed = v.safeParse(FieldRuleSchema, item);
    if (!parsed.success) {
      errors.push(...issuesOf(path, parsed.issues));
      return;
    }
    const rule = parsed.output;
    checkId(path, rule.id);
    for (const issue of [
      ...validateSites(rule.sites ?? []),
      ...validateRule(rule, selectorValid),
    ]) {
      errors.push(`${path}.${issue.path}: ${issue.message}`);
    }
    rules.push(rule);
  });
  const overrides: RecordOverride[] = [];
  envelope.output.overrides.forEach((item, index) => {
    const path = `overrides[${String(index)}]`;
    const parsed = v.safeParse(RecordOverrideSchema, item);
    if (!parsed.success) {
      errors.push(...issuesOf(path, parsed.issues));
      return;
    }
    const override = parsed.output;
    checkId(path, override.id);
    for (const issue of [
      ...validateSites(override.sites ?? []),
      ...validateOverride(override, samples, today),
    ]) {
      errors.push(`${path}.${issue.path}: ${issue.message}`);
    }
    overrides.push(override);
  });
  if (errors.length > 0) return { ok: false, errors };

  const { format, schemaVersion, name, source, exportedAt, settings } = envelope.output;
  const file: ConfigFile = {
    format,
    schemaVersion,
    name,
    ...(source === undefined ? {} : { source }),
    exportedAt,
    rules,
    overrides,
    settings,
  };
  return { ok: true, file, hash: hashOf(file) };
}

/** JSON with object keys sorted, so key order does not change the hash. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (typeof value === 'object' && value !== null) {
    const entries = Object.entries(value)
      .filter(([, item]) => item !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

/** A short FNV-1a hash of the normalised content: enough to tell versions apart. */
export function hashOf(value: unknown): string {
  let hash = 0x811c9dc5;
  for (const char of canonical(value)) {
    hash ^= char.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0').slice(0, 6);
}

export function teamLayerOf(file: ConfigFile, hash: string, importedAt: string): TeamLayer {
  return {
    name: file.name,
    ...(file.source === undefined ? {} : { source: file.source }),
    exportedAt: file.exportedAt,
    importedAt,
    hash,
    rules: file.rules,
    overrides: file.overrides,
    settings: file.settings,
  };
}

// ---------------------------------------------------------------- export

/** Name of an export made without a team layer. */
export const DEFAULT_EXPORT_NAME = 'My config';

/** Relative so it resolves next to the file in the team repo; the extension ignores it. */
export const SCHEMA_FILE = 'form-filler.config.schema.json';

/** Which parts an export carries, and an optional name (defaults to the team's). */
export interface ExportParts {
  team: boolean;
  mine: boolean;
  settings: boolean;
  name?: string;
}

export type ExportedConfig = ConfigFile & { $schema: string };

/** Site tier first, then global, each personal before team; team items a personal id shadows drop out. */
function flattened<T extends { id: string; sites?: string[] | undefined }>(
  mine: readonly T[],
  team: readonly T[],
): T[] {
  const own = new Set(mine.map((item) => item.id));
  const theirs = team.filter((item) => !own.has(item.id));
  const tier = (site: boolean) => (item: T) => isSiteScoped(item) === site;
  return [
    ...mine.filter(tier(true)),
    ...theirs.filter(tier(true)),
    ...mine.filter(tier(false)),
    ...theirs.filter(tier(false)),
  ];
}

/**
 * One config file from the chosen parts, flattened in evaluation order. The
 * user's team-item toggles are per-user state and stay out of the file; a
 * re-import keeps them by id. Only "mine" is the backup path.
 */
export function exportConfig(config: StoredConfig, parts: ExportParts, now: Date): ExportedConfig {
  const team = parts.team ? config.team : null;
  const mine = parts.mine ? config.personal : { rules: [], overrides: [], settings: {} };
  const source = team?.source;
  let settings: PersonalSettings = {};
  if (parts.settings) {
    settings = effectiveSettings({
      ...config,
      personal: { ...config.personal, settings: mine.settings },
      team,
    });
  }
  return {
    $schema: `./${SCHEMA_FILE}`,
    format: CONFIG_FORMAT,
    schemaVersion: SCHEMA_VERSION,
    name: parts.name ?? config.team?.name ?? DEFAULT_EXPORT_NAME,
    ...(source === undefined ? {} : { source }),
    exportedAt: now.toISOString(),
    rules: flattened(mine.rules, team?.rules ?? []),
    overrides: flattened(mine.overrides, team?.overrides ?? []),
    settings,
  };
}

// ---------------------------------------------------------------- diff preview

export interface ItemDiff {
  added: string[];
  removed: string[];
  changed: string[];
}

export interface TeamDiff {
  rules: ItemDiff;
  overrides: ItemDiff;
  /** `defaultLocale en→ja`, `siteLocales https://a.test —→ja`. */
  settings: string[];
}

function diffItems<T extends { id: string }>(
  before: readonly T[],
  after: readonly T[],
  name: (item: T) => string,
): ItemDiff {
  const old = new Map(before.map((item) => [item.id, item]));
  const ids = new Set(after.map((item) => item.id));
  return {
    added: after.filter((item) => !old.has(item.id)).map(name),
    removed: before.filter((item) => !ids.has(item.id)).map(name),
    changed: after
      .filter((item) => {
        const previous = old.get(item.id);
        return previous !== undefined && canonical(previous) !== canonical(item);
      })
      .map(name),
  };
}

const shown = (value: string | boolean | undefined): string =>
  value === undefined ? '—' : String(value);

function diffSettings(before: PersonalSettings, after: PersonalSettings): string[] {
  const changes: string[] = [];
  for (const key of ['defaultLocale', 'safePhones'] as const) {
    if (before[key] !== after[key]) {
      changes.push(`${key} ${shown(before[key])}→${shown(after[key])}`);
    }
  }
  const was = before.siteLocales ?? {};
  const now = after.siteLocales ?? {};
  for (const origin of [...new Set([...Object.keys(was), ...Object.keys(now)])].sort()) {
    if (was[origin] !== now[origin]) {
      changes.push(`siteLocales ${origin} ${shown(was[origin])}→${shown(now[origin])}`);
    }
  }
  return changes;
}

/** What importing `next` changes against the current team layer. */
export function diffTeam(current: TeamLayer | null, next: ConfigFile): TeamDiff {
  return {
    rules: diffItems(current?.rules ?? [], next.rules, displayName),
    overrides: diffItems(current?.overrides ?? [], next.overrides, displayOverrideName),
    settings: diffSettings(current?.settings ?? {}, next.settings),
  };
}

/** Ids of the user's own rules and overrides that the file now carries. */
export function personalIdsInFile(config: StoredConfig, file: ConfigFile): string[] {
  const ids = new Set([...file.rules, ...file.overrides].map((item) => item.id));
  return [...config.personal.rules, ...config.personal.overrides]
    .map((item) => item.id)
    .filter((id) => ids.has(id));
}

// ---------------------------------------------------------------- lifecycle

/**
 * Replace the team layer whole. Toggles of ids still in it carry over; the
 * rest are pruned. `removeMine` names personal items to drop (now team items).
 */
export function importTeam(
  config: StoredConfig,
  team: TeamLayer,
  removeMine: readonly string[],
): StoredConfig {
  const drop = new Set(removeMine);
  const ids = new Set([...team.rules, ...team.overrides].map((item) => item.id));
  return {
    ...config,
    personal: {
      ...config.personal,
      rules: config.personal.rules.filter((rule) => !drop.has(rule.id)),
      overrides: config.personal.overrides.filter((override) => !drop.has(override.id)),
    },
    team,
    disabledTeamRuleIds: config.disabledTeamRuleIds.filter((id) => ids.has(id)),
  };
}

/** Clear the team layer and its toggles; personal items stay. */
export function removeTeam(config: StoredConfig): StoredConfig {
  return { ...config, team: null, disabledTeamRuleIds: [] };
}

/** Turn a team rule or override off (or back on) for this user only. */
export function withTeamItemDisabled(
  config: StoredConfig,
  id: string,
  disabled: boolean,
): StoredConfig {
  const rest = config.disabledTeamRuleIds.filter((item) => item !== id);
  return { ...config, disabledTeamRuleIds: disabled ? [...rest, id] : rest };
}

/** Copy a team rule or override into the personal layer under a new id. */
export function duplicateToPersonal(config: StoredConfig, id: string, newId: string): StoredConfig {
  const rule = config.team?.rules.find((item) => item.id === id);
  if (rule !== undefined) {
    return {
      ...config,
      personal: { ...config.personal, rules: [...config.personal.rules, { ...rule, id: newId }] },
    };
  }
  const override = config.team?.overrides.find((item) => item.id === id);
  if (override === undefined) return config;
  return {
    ...config,
    personal: {
      ...config.personal,
      overrides: [...config.personal.overrides, { ...override, id: newId }],
    },
  };
}

// ---------------------------------------------------------------- precedence

export type Layered<T> = T & { layer: Layer };

/** Specificity first, then ownership: personal site → team site → personal global → team global. */
function layered<T extends { id: string; enabled: boolean; sites?: string[] | undefined }>(
  mine: readonly T[],
  team: readonly T[],
  disabled: readonly string[],
  origin: string | undefined,
): Layered<T>[] {
  const off = new Set(disabled);
  const own = mine
    .filter((item) => item.enabled)
    .map((item) => ({ ...item, layer: 'mine' as const }));
  const theirs = team
    .filter((item) => item.enabled && !off.has(item.id))
    .map((item) => ({ ...item, layer: 'team' as const }));
  const global = (list: readonly Layered<T>[]): Layered<T>[] =>
    list.filter((item) => !isSiteScoped(item));
  return [
    ...siteItemsFor(own, origin),
    ...siteItemsFor(theirs, origin),
    ...global(own),
    ...global(theirs),
  ];
}

/** The enabled field rules that run on the page at `origin`, in evaluation order. */
export function effectiveRules(config: StoredConfig, origin: string | undefined): FieldRule[] {
  return layered(
    config.personal.rules,
    config.team?.rules ?? [],
    config.disabledTeamRuleIds,
    origin,
    // The layer is dropped on purpose: the engine takes plain rules.
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
  ).map(({ layer: _layer, ...rule }) => rule);
}

/** The enabled record overrides for `origin`, in evaluation order, each with its layer. */
export function effectiveOverrides(
  config: StoredConfig,
  origin: string | undefined,
): Layered<RecordOverride>[] {
  return layered(
    config.personal.overrides,
    config.team?.overrides ?? [],
    config.disabledTeamRuleIds,
    origin,
  );
}

/** Which layer a rule or override id belongs to; the personal one wins a shared id. */
export function layerOfRule(config: StoredConfig, id: string): Layer | undefined {
  const has = (list: readonly { id: string }[]): boolean => list.some((item) => item.id === id);
  if (has(config.personal.rules) || has(config.personal.overrides)) return 'mine';
  if (has(config.team?.rules ?? []) || has(config.team?.overrides ?? [])) return 'team';
  return undefined;
}

// ---------------------------------------------------------------- settings

/** The settings a fill uses: team defaults and seeds, each personal value winning. */
export function effectiveSettings(config: StoredConfig): PersonalSettings {
  const team = config.team?.settings ?? {};
  const mine = config.personal.settings;
  const settings: PersonalSettings = {};
  const defaultLocale = mine.defaultLocale ?? team.defaultLocale;
  if (defaultLocale !== undefined) settings.defaultLocale = defaultLocale;
  const safePhones = mine.safePhones ?? team.safePhones;
  if (safePhones !== undefined) settings.safePhones = safePhones;
  const siteLocales = { ...team.siteLocales, ...mine.siteLocales };
  if (Object.keys(siteLocales).length > 0) settings.siteLocales = siteLocales;
  return settings;
}

/** Where a global setting's value comes from. */
export function settingSource(config: StoredConfig, key: GlobalSettingKey): SettingSource {
  if (config.personal.settings[key] !== undefined) return 'mine';
  if (config.team?.settings[key] !== undefined) return 'team';
  return 'default';
}

/** Where an origin's locale comes from: the user's choice, the team seed, or the default. */
export function siteLocaleSource(config: StoredConfig, origin: string): SettingSource {
  if (config.personal.settings.siteLocales?.[origin] !== undefined) return 'mine';
  if (config.team?.settings.siteLocales?.[origin] !== undefined) return 'team';
  return 'default';
}

// ---------------------------------------------------------------- staleness

const STALE_AFTER = 30 * 24 * 60 * 60 * 1000;

/** Whether the export is more than 30 days old. */
export function isStale(exportedAt: string, now: Date): boolean {
  const time = Date.parse(exportedAt);
  return !Number.isNaN(time) && now.getTime() - time > STALE_AFTER;
}

/** What the report records about the team config a fill ran with. */
export function teamConfigRef(
  team: TeamLayer | null,
): { name: string; exportedAt: string; hash: string } | null {
  return team === null ? null : { name: team.name, exportedAt: team.exportedAt, hash: team.hash };
}
