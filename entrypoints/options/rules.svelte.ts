import { browser } from 'wxt/browser';
import { moveRule, pasteRule, upsertRule, type FieldRule } from '../../src/shared/rules';
import {
  CONFIG_KEY,
  loadConfig,
  readConfig,
  updateConfig,
  warnSettings,
  withRules,
} from '../../src/shared/settings';

/** The personal field rules, kept in step with `storage.local`. */
class RulesStore {
  rules = $state<FieldRule[]>([]);
  loaded = $state(false);
  error = $state<string | undefined>(undefined);

  async load(): Promise<void> {
    const config = await loadConfig(browser.storage.local, warnSettings);
    this.rules = config.personal.rules;
    this.loaded = true;
    browser.storage.local.onChanged.addListener((changes) => {
      const change = changes[CONFIG_KEY];
      if (change === undefined) return;
      this.rules = readConfig(change.newValue, warnSettings).personal.rules;
    });
  }

  /** Replace the list with `change(list)` and save it. */
  async #save(change: (rules: readonly FieldRule[]) => FieldRule[]): Promise<void> {
    this.rules = change(this.rules);
    try {
      const saved = await updateConfig(
        browser.storage.local,
        (config) => withRules(config, change(config.personal.rules)),
        warnSettings,
      );
      this.rules = saved.personal.rules;
      this.error = undefined;
    } catch (error) {
      this.error = `Could not save: ${String(error)}`;
    }
  }

  upsert(rule: FieldRule): Promise<void> {
    return this.#save((rules) => upsertRule(rules, rule));
  }

  remove(id: string): Promise<void> {
    return this.#save((rules) => rules.filter((rule) => rule.id !== id));
  }

  setEnabled(id: string, enabled: boolean): Promise<void> {
    return this.#save((rules) =>
      rules.map((rule) => (rule.id === id ? { ...rule, enabled } : rule)),
    );
  }

  move(id: string, to: number): Promise<void> {
    return this.#save((rules) => moveRule(rules, id, to));
  }

  /** Append a pasted rule; returns the id it got (a new one when it collided). */
  async paste(rule: FieldRule): Promise<string> {
    const fresh = crypto.randomUUID();
    const id = pasteRule(this.rules, rule, () => fresh).at(-1)?.id ?? fresh;
    await this.#save((rules) => pasteRule(rules, { ...rule, id }));
    return id;
  }
}

export const rulesStore = new RulesStore();
