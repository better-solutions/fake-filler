<script lang="ts">
  import { onMount } from 'svelte';
  import { browser } from 'wxt/browser';
  import { grantPatterns } from '../../src/shared/frames';
  import { LOCALES, type Locale } from '../../src/shared/locale';
  import { parseRefillResult, type FillFromSeedRequest } from '../../src/shared/messages';
  import { parseSeedInput, seedTabChoices, type SeedTabChoice } from '../../src/shared/seed-tool';

  let seedInput = $state('');
  let locale = $state<Locale>('en');
  let tabId = $state<number | undefined>(undefined);
  let choices = $state<SeedTabChoice[]>([]);
  let busy = $state(false);
  let notice = $state<{ text: string; error: boolean } | undefined>(undefined);

  const seed = $derived(parseSeedInput(seedInput));
  const seedError = $derived(
    seedInput.trim() !== '' && seed === undefined
      ? 'Not a seed: paste the number from a fill report'
      : undefined,
  );
  const target = $derived(choices.find((choice) => choice.tabId === tabId && choice.selectable));

  /** The options page has no activeTab grant: only tabs on a granted origin can be filled. */
  async function loadTabs(): Promise<void> {
    const tabs = await browser.tabs.query({});
    const origins = [
      ...new Set(seedTabChoices(tabs, () => false).flatMap(({ origin }) => origin ?? [])),
    ];
    const access = await Promise.all(
      origins.map((origin) => browser.permissions.contains({ origins: grantPatterns([origin]) })),
    );
    const granted = origins.filter((_origin, index) => access[index] === true);
    choices = seedTabChoices(tabs, (origin) => granted.includes(origin));
  }

  onMount(() => {
    const refresh = (): void => {
      loadTabs().catch((error: unknown) => {
        notice = { text: `Could not list tabs: ${String(error)}`, error: true };
      });
    };
    refresh();
    browser.tabs.onCreated.addListener(refresh);
    browser.tabs.onUpdated.addListener(refresh);
    browser.tabs.onRemoved.addListener(refresh);
    browser.permissions.onAdded.addListener(refresh);
    browser.permissions.onRemoved.addListener(refresh);
    return () => {
      browser.tabs.onCreated.removeListener(refresh);
      browser.tabs.onUpdated.removeListener(refresh);
      browser.tabs.onRemoved.removeListener(refresh);
      browser.permissions.onAdded.removeListener(refresh);
      browser.permissions.onRemoved.removeListener(refresh);
    };
  });

  async function fill(): Promise<void> {
    if (seed === undefined || target === undefined) return;
    busy = true;
    notice = undefined;
    const request: FillFromSeedRequest = {
      type: 'fill-from-seed',
      tabId: target.tabId,
      seed,
      locale,
    };
    try {
      const reply = parseRefillResult(await browser.runtime.sendMessage(request));
      notice =
        reply?.ok === true
          ? { text: `Filled “${target.label}”. Its fill report shows the result.`, error: false }
          : { text: `Fill failed: ${reply?.error ?? 'no reply'}`, error: true };
    } catch (error: unknown) {
      notice = { text: `Fill failed: ${String(error)}`, error: true };
    } finally {
      busy = false;
    }
  }

  const select = 'rounded border border-stone-300 bg-white px-2 py-1 text-sm';
</script>

<div class="flex max-w-2xl flex-col gap-3">
  <h3 class="text-sm font-semibold">Re-fill from seed</h3>
  <p class="text-sm text-stone-500">
    Paste the seed from someone's fill report to fill a tab with the same person. Your own rules and
    overrides apply, so results can differ from the original reporter's.
  </p>
  <form
    class="flex flex-col gap-3"
    onsubmit={(event) => {
      event.preventDefault();
      void fill();
    }}
  >
    <label class="flex items-center gap-3">
      <span class="w-24 text-sm">Seed</span>
      <input
        class="flex-1 rounded border border-stone-300 bg-white px-2 py-1 font-mono text-sm"
        placeholder="e.g. 20261128"
        data-testid="seed-input"
        bind:value={seedInput}
      />
    </label>
    {#if seedError}<p class="text-xs text-red-700" data-testid="seed-error">{seedError}</p>{/if}
    <div class="flex items-center gap-3">
      <span class="w-24 text-sm">Locale</span>
      <div class="flex gap-1" data-testid="seed-locale">
        {#each LOCALES as option (option)}
          <button
            type="button"
            class={[
              'rounded border px-2 py-0.5 text-xs',
              locale === option
                ? 'border-stone-700 bg-stone-700 text-white'
                : 'border-stone-300 bg-white hover:bg-stone-100',
            ]}
            aria-pressed={locale === option}
            onclick={() => (locale = option)}
          >
            {option.toUpperCase()}
          </button>
        {/each}
      </div>
    </div>
    <label class="flex items-center gap-3">
      <span class="w-24 text-sm">Target tab</span>
      <select class={[select, 'min-w-0 flex-1']} data-testid="seed-tab" bind:value={tabId}>
        <option value={undefined}>Choose a tab…</option>
        {#each choices as choice (choice.tabId)}
          <option value={choice.tabId} disabled={!choice.selectable} data-testid="seed-tab-option">
            {choice.label}{choice.selectable
              ? ''
              : choice.restricted
                ? ' — can’t be filled'
                : ' — no access'}
          </option>
        {/each}
      </select>
    </label>
    {#if choices.some((choice) => !choice.selectable && !choice.restricted)}
      <p class="text-xs text-stone-500" data-testid="seed-tab-hint">
        Tabs without access can't be filled from here. Fill the page once, then use “Grant access”
        in its fill report.
      </p>
    {/if}
    <div>
      <button
        type="submit"
        class="rounded bg-stone-800 px-3 py-1 text-sm text-white disabled:opacity-40"
        data-testid="seed-fill"
        disabled={busy || seed === undefined || target === undefined}
      >
        {busy ? 'Filling…' : 'Fill'}
      </button>
    </div>
  </form>
  {#if notice}
    <p
      class={['text-xs', notice.error ? 'text-red-700' : 'text-stone-600']}
      data-testid="seed-notice"
    >
      {notice.text}
    </p>
  {/if}
</div>
