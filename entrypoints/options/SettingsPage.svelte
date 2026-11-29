<script lang="ts">
  import { isLocale, LOCALES, type Locale } from '../../src/shared/locale';
  import { BUILT_IN_LOCALE, defaultLocaleOf, safePhonesOf } from '../../src/shared/settings';
  import { effectiveSettings, settingSource, siteLocaleSource } from '../../src/shared/team';
  import { originOfInput } from '../../src/shared/sites';
  import SourceBadge from './SourceBadge.svelte';
  import Toggle from './Toggle.svelte';
  import { rulesStore } from './rules.svelte';

  /** What fills use: team defaults and seeds beneath the user's own values. */
  const settings = $derived(effectiveSettings(rulesStore.config));
  const mine = $derived(rulesStore.settings);
  const team = $derived(rulesStore.team?.settings ?? {});
  const siteEntries = $derived(
    Object.entries(settings.siteLocales ?? {}).sort(([a], [b]) => a.localeCompare(b)),
  );
  /** What a reset falls back to: the team value, else the built-in default. */
  const localeFallback = $derived(team.defaultLocale ?? BUILT_IN_LOCALE);
  const phonesFallback = $derived(team.safePhones ?? false);

  let newOrigin = $state('');
  let newLocale = $state<Locale>('ja');
  let addError = $state<string | undefined>(undefined);

  function addSite(): void {
    const origin = originOfInput(newOrigin);
    if (origin === undefined) {
      addError = 'Not an origin';
      return;
    }
    addError = undefined;
    newOrigin = '';
    void rulesStore.setSiteLocale(origin, newLocale);
  }

  const select = 'rounded border border-stone-300 bg-white px-2 py-1 text-sm';
  const link = 'text-xs text-sky-700 hover:underline';
</script>

<div class="flex max-w-2xl flex-col gap-8">
  {#if rulesStore.error}<p class="text-xs text-red-700">{rulesStore.error}</p>{/if}
  <section class="flex flex-col gap-3">
    <h3 class="text-sm font-semibold">Global</h3>
    <div class="flex items-center gap-3" data-testid="setting-default-locale">
      <span class="w-44 text-sm">Default locale</span>
      <select
        class={select}
        data-testid="default-locale"
        value={defaultLocaleOf(settings)}
        onchange={(event) => {
          const value = event.currentTarget.value;
          if (isLocale(value)) void rulesStore.setSetting('defaultLocale', value);
        }}
      >
        {#each LOCALES as locale (locale)}
          <option value={locale}>{locale.toUpperCase()}</option>
        {/each}
      </select>
      <SourceBadge
        source={settingSource(rulesStore.config, 'defaultLocale')}
        testid="default-locale-source"
      />
      {#if mine.defaultLocale !== undefined}
        <button
          type="button"
          class={link}
          data-testid="default-locale-reset"
          onclick={() => void rulesStore.setSetting('defaultLocale', undefined)}
        >
          Reset to {localeFallback.toUpperCase()}
        </button>
      {/if}
    </div>
    <div class="flex items-center gap-3" data-testid="setting-safe-phones">
      <span class="w-44 text-sm">Safe phone numbers</span>
      <Toggle
        on={safePhonesOf(settings)}
        label="Safe phone numbers"
        onchange={(on: boolean) => void rulesStore.setSetting('safePhones', on)}
      />
      <SourceBadge
        source={settingSource(rulesStore.config, 'safePhones')}
        testid="safe-phones-source"
      />
      {#if mine.safePhones !== undefined}
        <button
          type="button"
          class={link}
          data-testid="safe-phones-reset"
          onclick={() => void rulesStore.setSetting('safePhones', undefined)}
        >
          Reset to {phonesFallback ? 'on' : 'off'}
        </button>
      {/if}
    </div>
    <p class="text-xs text-stone-500">
      Safe phone numbers keep only the last four digits behind a fixed test prefix.
    </p>
  </section>

  <section class="flex flex-col gap-3">
    <h3 class="text-sm font-semibold">Per-site locales</h3>
    <table class="w-full text-sm" data-testid="site-locales">
      <thead class="text-left text-xs text-stone-500">
        <tr>
          <th class="py-1 font-normal">Origin</th><th class="font-normal">Locale</th><th></th>
        </tr>
      </thead>
      <tbody>
        {#each siteEntries as [origin, locale] (origin)}
          {@const source = siteLocaleSource(rulesStore.config, origin)}
          <tr class="border-t border-stone-200" data-testid="site-locale-row">
            <td class="py-2 font-mono text-xs" data-testid="site-locale-origin">{origin}</td>
            <td>
              <select
                class={select}
                data-testid="site-locale-select"
                value={locale}
                onchange={(event) => {
                  const value = event.currentTarget.value;
                  if (isLocale(value)) void rulesStore.setSiteLocale(origin, value);
                }}
              >
                {#each LOCALES as option (option)}
                  <option value={option}>{option.toUpperCase()}</option>
                {/each}
              </select>
            </td>
            <td class="flex items-center justify-end gap-3 py-2">
              <SourceBadge {source} testid="site-locale-row-source" />
              {#if source === 'mine'}
                <button
                  type="button"
                  class={link}
                  data-testid="site-locale-remove"
                  title={team.siteLocales?.[origin] === undefined
                    ? 'Remove: the site inherits the default locale'
                    : 'Reset: the site falls back to the team locale'}
                  onclick={() => void rulesStore.setSiteLocale(origin, undefined)}
                >
                  {team.siteLocales?.[origin] === undefined ? 'Remove' : 'Reset'}
                </button>
              {/if}
            </td>
          </tr>
        {:else}
          <tr>
            <td colspan="3" class="py-2 text-xs text-stone-400">
              No per-site locales: every site uses the default.
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
    <form
      class="flex items-start gap-2"
      onsubmit={(event) => {
        event.preventDefault();
        addSite();
      }}
    >
      <div class="flex flex-1 flex-col gap-1">
        <input
          class="rounded border border-stone-300 bg-white px-2 py-1 font-mono text-xs"
          placeholder="https://example.com"
          data-testid="site-locale-add-origin"
          bind:value={newOrigin}
        />
        {#if addError}<p class="text-xs text-red-700">{addError}</p>{/if}
      </div>
      <select class={select} data-testid="site-locale-add-locale" bind:value={newLocale}>
        {#each LOCALES as locale (locale)}
          <option value={locale}>{locale.toUpperCase()}</option>
        {/each}
      </select>
      <button
        type="submit"
        class="rounded bg-stone-900 px-3 py-1 text-sm text-white"
        data-testid="site-locale-add"
      >
        Add
      </button>
    </form>
  </section>
</div>
