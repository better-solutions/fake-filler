import { browser } from 'wxt/browser';
import { type RecordOverride } from '../../src/shared/overrides';
import type { Locale } from '../../src/shared/locale';
import { pasteRule, upsertById, type FieldRule } from '../../src/shared/rules';
import { moveInTier } from '../../src/shared/sites';
import {
  duplicateToPersonal,
  importTeam,
  removeTeam,
  withTeamItemDisabled,
  type TeamLayer,
} from '../../src/shared/team';
import {
  CONFIG_KEY,
  defaultConfig,
  loadConfig,
  readConfig,
  updateConfig,
  warnSettings,
  withOverrides,
  withRules,
  withSetting,
  withSiteLocale,
  type GlobalSettingKey,
  type PersonalSettings,
  type StoredConfig,
} from '../../src/shared/settings';

/**
 * The personal field rules, record overrides and settings, and the team layer
 * beneath them, kept in step with `storage.local`.
 */
class RulesStore {
  rules = $state<FieldRule[]>([]);
  overrides = $state<RecordOverride[]>([]);
  settings = $state<PersonalSettings>({});
  team = $state<TeamLayer | null>(null);
  disabledTeamIds = $state<ReadonlySet<string>>(new Set());
  /** The whole config as last shown, for the layered lookups in `team.ts`. */
  config = $state<StoredConfig>(defaultConfig());
  loaded = $state(false);
  error = $state<string | undefined>(undefined);

  /** The last config read or saved, so a change can be shown before it is stored. */
  #config: StoredConfig = defaultConfig();

  #take(config: StoredConfig): void {
    this.#config = config;
    this.rules = config.personal.rules;
    this.overrides = config.personal.overrides;
    this.settings = config.personal.settings;
    this.team = config.team;
    this.disabledTeamIds = new Set(config.disabledTeamRuleIds);
    this.config = config;
  }

  async load(): Promise<void> {
    this.#take(await loadConfig(browser.storage.local, warnSettings));
    this.loaded = true;
    browser.storage.local.onChanged.addListener((changes) => {
      const change = changes[CONFIG_KEY];
      if (change === undefined) return;
      this.#take(readConfig(change.newValue, warnSettings));
    });
  }

  /** Apply `change` to the shown config at once, then save it on the stored one. */
  async #save(change: (config: StoredConfig) => StoredConfig): Promise<void> {
    this.#take(change(this.#config));
    try {
      this.#take(await updateConfig(browser.storage.local, change, warnSettings));
      this.error = undefined;
    } catch (error) {
      this.error = `Could not save: ${String(error)}`;
    }
  }

  #saveRules(change: (rules: readonly FieldRule[]) => FieldRule[]): Promise<void> {
    return this.#save((config) => withRules(config, change(config.personal.rules)));
  }

  #saveOverrides(change: (list: readonly RecordOverride[]) => RecordOverride[]): Promise<void> {
    return this.#save((config) => withOverrides(config, change(config.personal.overrides)));
  }

  upsert(rule: FieldRule): Promise<void> {
    return this.#saveRules((rules) => upsertById(rules, rule));
  }

  remove(id: string): Promise<void> {
    return this.#saveRules((rules) => rules.filter((rule) => rule.id !== id));
  }

  setEnabled(id: string, enabled: boolean): Promise<void> {
    return this.#saveRules((rules) =>
      rules.map((rule) => (rule.id === id ? { ...rule, enabled } : rule)),
    );
  }

  /** Move a rule before another of its tier, or to its tier's end. */
  move(id: string, beforeId: string | undefined): Promise<void> {
    return this.#saveRules((rules) => moveInTier(rules, id, beforeId));
  }

  /** Flip `enabled` on the given rules and overrides at once (the site header's bulk toggle). */
  setManyEnabled(ids: ReadonlySet<string>, enabled: boolean): Promise<void> {
    const flip = <T extends { id: string; enabled: boolean }>(list: readonly T[]): T[] =>
      list.map((item) => (ids.has(item.id) ? { ...item, enabled } : item));
    return this.#save((config) =>
      withOverrides(
        withRules(config, flip(config.personal.rules)),
        flip(config.personal.overrides),
      ),
    );
  }

  /** Save (or with `undefined`, reset) the locale of one exact origin. */
  setSiteLocale(origin: string, locale: Locale | undefined): Promise<void> {
    return this.#save((config) => withSiteLocale(config, origin, locale));
  }

  /** Save (or with `undefined`, reset) one global setting. */
  setSetting<K extends GlobalSettingKey>(
    key: K,
    value: PersonalSettings[K] | undefined,
  ): Promise<void> {
    return this.#save((config) => withSetting(config, key, value));
  }

  /** Append a pasted rule; returns the id it got (a new one when it collided). */
  async paste(rule: FieldRule): Promise<string> {
    const fresh = crypto.randomUUID();
    const id = pasteRule(this.rules, rule, () => fresh).at(-1)?.id ?? fresh;
    await this.#saveRules((rules) => pasteRule(rules, { ...rule, id }));
    return id;
  }

  upsertOverride(override: RecordOverride): Promise<void> {
    return this.#saveOverrides((list) => upsertById(list, override));
  }

  removeOverride(id: string): Promise<void> {
    return this.#saveOverrides((list) => list.filter((o) => o.id !== id));
  }

  setOverrideEnabled(id: string, enabled: boolean): Promise<void> {
    return this.#saveOverrides((list) => list.map((o) => (o.id === id ? { ...o, enabled } : o)));
  }

  moveOverride(id: string, beforeId: string | undefined): Promise<void> {
    return this.#saveOverrides((list) => moveInTier(list, id, beforeId));
  }

  /** Replace the team layer, dropping the personal items it now carries. */
  importTeam(team: TeamLayer, removeMine: readonly string[]): Promise<void> {
    return this.#save((config) => importTeam(config, team, removeMine));
  }

  removeTeam(): Promise<void> {
    return this.#save(removeTeam);
  }

  /** Turn a team rule or override off (or on) for this user only. */
  setTeamItemDisabled(id: string, disabled: boolean): Promise<void> {
    return this.#save((config) => withTeamItemDisabled(config, id, disabled));
  }

  /** Copy a team rule or override into the personal layer; returns the copy's id. */
  async duplicate(id: string): Promise<string> {
    const copy = crypto.randomUUID();
    await this.#save((config) => duplicateToPersonal(config, id, copy));
    return copy;
  }
}

export const rulesStore = new RulesStore();
