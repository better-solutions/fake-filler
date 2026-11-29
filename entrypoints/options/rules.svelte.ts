import { browser } from 'wxt/browser';
import { upsertOverride, type RecordOverride } from '../../src/shared/overrides';
import { moveRule, pasteRule, upsertRule, type FieldRule } from '../../src/shared/rules';
import {
  CONFIG_KEY,
  defaultConfig,
  loadConfig,
  readConfig,
  updateConfig,
  warnSettings,
  withOverrides,
  withRules,
  type StoredConfig,
} from '../../src/shared/settings';

/** The personal field rules and record overrides, kept in step with `storage.local`. */
class RulesStore {
  rules = $state<FieldRule[]>([]);
  overrides = $state<RecordOverride[]>([]);
  loaded = $state(false);
  error = $state<string | undefined>(undefined);

  /** The last config read or saved, so a change can be shown before it is stored. */
  #config: StoredConfig = defaultConfig();

  #take(config: StoredConfig): void {
    this.#config = config;
    this.rules = config.personal.rules;
    this.overrides = config.personal.overrides;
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
    return this.#saveRules((rules) => upsertRule(rules, rule));
  }

  remove(id: string): Promise<void> {
    return this.#saveRules((rules) => rules.filter((rule) => rule.id !== id));
  }

  setEnabled(id: string, enabled: boolean): Promise<void> {
    return this.#saveRules((rules) =>
      rules.map((rule) => (rule.id === id ? { ...rule, enabled } : rule)),
    );
  }

  move(id: string, to: number): Promise<void> {
    return this.#saveRules((rules) => moveRule(rules, id, to));
  }

  /** Append a pasted rule; returns the id it got (a new one when it collided). */
  async paste(rule: FieldRule): Promise<string> {
    const fresh = crypto.randomUUID();
    const id = pasteRule(this.rules, rule, () => fresh).at(-1)?.id ?? fresh;
    await this.#saveRules((rules) => pasteRule(rules, { ...rule, id }));
    return id;
  }

  upsertOverride(override: RecordOverride): Promise<void> {
    return this.#saveOverrides((list) => upsertOverride(list, override));
  }

  removeOverride(id: string): Promise<void> {
    return this.#saveOverrides((list) => list.filter((o) => o.id !== id));
  }

  setOverrideEnabled(id: string, enabled: boolean): Promise<void> {
    return this.#saveOverrides((list) => list.map((o) => (o.id === id ? { ...o, enabled } : o)));
  }

  moveOverride(id: string, to: number): Promise<void> {
    return this.#saveOverrides((list) => moveRule(list, id, to));
  }
}

export const rulesStore = new RulesStore();
