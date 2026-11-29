import * as v from 'valibot';
import { LocaleSchema, type Locale } from './locale';
import { RecordOverrideSchema, type RecordOverride } from './overrides';
import { FieldRuleSchema, type FieldRule } from './rules';

/** Bumped whenever the stored shape changes; each bump adds a migration. */
export const SCHEMA_VERSION = 1;

/** The user's own settings. Every key is optional: unset means "inherit". */
export const PersonalSettingsSchema = v.object({
  defaultLocale: v.optional(LocaleSchema),
  safePhones: v.optional(v.boolean()),
  /** Exact origin (scheme + host + port) → locale, set from the popup or "Fill page as". */
  siteLocales: v.optional(v.record(v.string(), LocaleSchema)),
});
export type PersonalSettings = v.InferOutput<typeof PersonalSettingsSchema>;

/**
 * The imported team config: read-only rules, overrides and setting defaults
 * beneath the personal layer, with what identifies the file it came from.
 */
export const TeamLayerSchema = v.object({
  name: v.string(),
  source: v.optional(v.string()),
  /** ISO time the maintainer exported the file. */
  exportedAt: v.string(),
  /** ISO time this browser imported it. */
  importedAt: v.string(),
  /** Short hash of the normalised file content. */
  hash: v.string(),
  rules: v.array(FieldRuleSchema),
  overrides: v.array(RecordOverrideSchema),
  settings: PersonalSettingsSchema,
});
export type TeamLayer = v.InferOutput<typeof TeamLayerSchema>;

/**
 * Everything `storage.local` keeps: the personal layer, the team layer (null
 * until a team config is imported) and the team items the user turned off.
 */
export const StoredConfigSchema = v.object({
  schemaVersion: v.literal(SCHEMA_VERSION),
  personal: v.object({
    /** Field rules in evaluation order: the first enabled rule that matches a field wins. */
    rules: v.array(FieldRuleSchema),
    /** Record overrides in evaluation order: per key, the first enabled override wins. */
    overrides: v.array(RecordOverrideSchema),
    settings: PersonalSettingsSchema,
  }),
  team: v.nullable(TeamLayerSchema),
  /** Team rule and override ids the user turned off for themselves. */
  disabledTeamRuleIds: v.array(v.string()),
});
export type StoredConfig = v.InferOutput<typeof StoredConfigSchema>;

export function defaultConfig(): StoredConfig {
  return {
    schemaVersion: SCHEMA_VERSION,
    personal: { rules: [], overrides: [], settings: {} },
    team: null,
    disabledTeamRuleIds: [],
  };
}

export type Log = (message: string, detail?: unknown) => void;

/** The extension's settings log: a console warning, since nothing else is kept. */
export const warnSettings: Log = (message, detail) => {
  console.warn(`[fake-filler] ${message}`, detail);
};

/** One step up the version chain: takes a version-N object, returns a version-N+1 one. May throw. */
export type Migration = (old: unknown) => unknown;

/** Migration steps keyed by the `schemaVersion` they upgrade from. */
export type Migrations = Readonly<Partial<Record<number, Migration>>>;

/** No past shape has shipped yet; ticket 14 adds the first step when rules land. */
const MIGRATIONS: Migrations = {};

const VersionedSchema = v.looseObject({ schemaVersion: v.pipe(v.number(), v.safeInteger()) });

/**
 * Parse what `storage.local` holds: migrate an older version up step by step,
 * then validate. Anything unreadable — no version, a newer version, a missing
 * or failing step, an invalid result — falls back to the defaults and is logged.
 */
export function readConfig(
  stored: unknown,
  log: Log,
  migrations: Migrations = MIGRATIONS,
): StoredConfig {
  if (stored === undefined) return defaultConfig();
  const fallback = (reason: string, detail?: unknown): StoredConfig => {
    log(`Stored settings ${reason}; using the defaults`, detail);
    return defaultConfig();
  };

  const versioned = v.safeParse(VersionedSchema, stored);
  if (!versioned.success) return fallback('have no schemaVersion', v.flatten(versioned.issues));
  let version = versioned.output.schemaVersion;
  if (version > SCHEMA_VERSION) {
    return fallback(`are from a newer version (${String(version)})`);
  }

  let current: unknown = stored;
  while (version < SCHEMA_VERSION) {
    const step = migrations[version];
    if (step === undefined) return fallback(`have no migration from version ${String(version)}`);
    try {
      current = step(current);
    } catch (error) {
      return fallback(`failed to migrate from version ${String(version)}`, error);
    }
    version += 1;
  }

  const result = v.safeParse(StoredConfigSchema, current);
  if (result.success) return result.output;
  return fallback('are invalid', v.flatten(result.issues));
}

/** The built-in default when neither the site nor the user picked a locale. */
export const BUILT_IN_LOCALE: Locale = 'en';

/** The locale the user saved for this exact origin, if any. */
export function siteLocaleOf(
  settings: PersonalSettings,
  origin: string | undefined,
): Locale | undefined {
  return origin === undefined ? undefined : settings.siteLocales?.[origin];
}

/** The global default: the user's own, else EN. */
export function defaultLocaleOf(settings: PersonalSettings): Locale {
  return settings.defaultLocale ?? BUILT_IN_LOCALE;
}

/**
 * The locale a fill asks for on the page at `origin` (the top-level tab's):
 * the site setting, else the global default. A JA-only field may still
 * upgrade it (`resolveLocale`); that upgrade is never saved.
 */
export function requestedLocale(settings: PersonalSettings, origin: string | undefined): Locale {
  return siteLocaleOf(settings, origin) ?? defaultLocaleOf(settings);
}

/** The per-site key of a page: scheme + host + port; `undefined` for pages with an opaque origin. */
export function originOf(url: string | undefined): string | undefined {
  if (url === undefined || !URL.canParse(url)) return undefined;
  const { origin } = new URL(url);
  return origin === 'null' ? undefined : origin;
}

/** Save `locale` for `origin`, or clear the origin's entry when `locale` is undefined. */
export function withSiteLocale(
  config: StoredConfig,
  origin: string,
  locale: Locale | undefined,
): StoredConfig {
  const { siteLocales = {}, ...rest } = config.personal.settings;
  const next = Object.fromEntries(Object.entries(siteLocales).filter(([key]) => key !== origin));
  if (locale !== undefined) next[origin] = locale;
  const settings: PersonalSettings =
    Object.keys(next).length === 0 ? rest : { ...rest, siteLocales: next };
  return { ...config, personal: { ...config.personal, settings } };
}

/** Safe phone numbers: the user's own choice, else off. */
export function safePhonesOf(settings: PersonalSettings): boolean {
  return settings.safePhones ?? false;
}

/** A global setting that is a single value (not the per-site map). */
export type GlobalSettingKey = 'defaultLocale' | 'safePhones';

/** Save one global setting, or clear it with `undefined` so it inherits the default. */
export function withSetting<K extends GlobalSettingKey>(
  config: StoredConfig,
  key: K,
  value: PersonalSettings[K] | undefined,
): StoredConfig {
  // The destructured key is dropped on purpose: `rest` is the settings without it.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { [key]: _previous, ...rest } = config.personal.settings;
  const settings: PersonalSettings = value === undefined ? rest : { ...rest, [key]: value };
  return { ...config, personal: { ...config.personal, settings } };
}

/** Replace the personal field rules. */
export function withRules(config: StoredConfig, rules: readonly FieldRule[]): StoredConfig {
  return { ...config, personal: { ...config.personal, rules: [...rules] } };
}

/** Replace the personal record overrides. */
export function withOverrides(
  config: StoredConfig,
  overrides: readonly RecordOverride[],
): StoredConfig {
  return { ...config, personal: { ...config.personal, overrides: [...overrides] } };
}

/** The `storage.local` key that holds the whole versioned config. */
export const CONFIG_KEY = 'config';

/** The slice of `chrome.storage.StorageArea` the config needs, so tests can pass a fake. */
export interface ConfigArea {
  get: (key: string) => Promise<Record<string, unknown>>;
  set: (items: Record<string, unknown>) => Promise<void>;
}

export async function loadConfig(area: ConfigArea, log: Log): Promise<StoredConfig> {
  const stored = await area.get(CONFIG_KEY);
  return readConfig(stored[CONFIG_KEY], log);
}

/**
 * Read, change and write the config back; returns what was saved. Unreadable
 * settings are replaced, but settings from a newer version make it throw.
 */
export async function updateConfig(
  area: ConfigArea,
  change: (config: StoredConfig) => StoredConfig,
  log: Log,
): Promise<StoredConfig> {
  const stored = (await area.get(CONFIG_KEY))[CONFIG_KEY];
  // After a downgrade, keep the newer build's settings intact rather than replace them with defaults.
  const versioned = v.safeParse(VersionedSchema, stored);
  if (versioned.success && versioned.output.schemaVersion > SCHEMA_VERSION) {
    throw new Error(
      `Settings were saved by a newer version (${String(versioned.output.schemaVersion)}); not overwriting them`,
    );
  }
  const next = change(readConfig(stored, log));
  await area.set({ [CONFIG_KEY]: next });
  return next;
}
