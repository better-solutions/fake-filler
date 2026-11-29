<script lang="ts">
  import { generate } from '../../src/generate';
  import {
    OVERRIDE_KEYS,
    generatedOverrideName,
    validateOverride,
    type RecordOverride,
  } from '../../src/shared/overrides';
  import { PLACEHOLDERS, renderTemplate, type RuleIssue } from '../../src/shared/rules';
  import { sitesOfText, validateSites } from '../../src/shared/sites';

  let {
    override,
    newId,
    defaultSites = [],
    onsave,
    ondelete,
    onduplicate,
  }: {
    /** The saved override being edited; unset for a new one. */
    override: RecordOverride | undefined;
    /** The id a new override gets. */
    newId: string;
    /** The sites a new override starts with: the selected site's host, if any. */
    defaultSites?: readonly string[];
    onsave: (override: RecordOverride) => void;
    ondelete: (id: string) => void;
    /** Set for a team item: the editor is read-only and offers a personal copy instead. */
    onduplicate?: ((id: string) => void) | undefined;
  } = $props();

  const readonly = $derived(onduplicate !== undefined);

  /** A fixed person for the samples, so they stay put while typing. */
  const SAMPLE_SEED = 20261129;
  const today = new Date();
  const samples = {
    en: generate({ seed: SAMPLE_SEED, locale: 'en', clock: () => today }),
    ja: generate({ seed: SAMPLE_SEED, locale: 'ja', clock: () => today }),
  };

  // The parent re-keys the editor per override.
  // svelte-ignore state_referenced_locally
  let draft = $state<RecordOverride>(
    override === undefined
      ? { id: newId, name: '', enabled: true, key: 'email', template: '' }
      : { ...override },
  );
  // svelte-ignore state_referenced_locally
  let sitesText = $state((override?.sites ?? defaultSites).join('\n'));
  let issues = $state<RuleIssue[]>([]);
  let notice = $state<string | undefined>(undefined);

  /** The override as edited, with the sites textarea; no `sites` key when it is global. */
  function current(): RecordOverride {
    const sites = sitesOfText(sitesText);
    const { id, name, enabled, key, template } = draft;
    return { id, name, enabled, ...(sites.length === 0 ? {} : { sites }), key, template };
  }

  function save(): void {
    if (readonly) return;
    notice = undefined;
    const next = current();
    const sites = next.sites ?? [];
    issues = [...validateSites(sites), ...validateOverride(next, [samples.en, samples.ja], today)];
    if (issues.length > 0) return;
    onsave(next);
    notice = 'Saved.';
  }

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(JSON.stringify(current(), null, 2));
      notice = 'Copied as JSON.';
    } catch (error) {
      notice = `Could not copy: ${String(error)}`;
    }
  }

  function sample(locale: 'en' | 'ja'): string {
    return draft.template === '' ? '—' : renderTemplate(draft.template, samples[locale], today);
  }

  const input = 'w-full rounded border border-stone-300 bg-white px-2 py-1 text-sm';
</script>

<form
  class="flex flex-col gap-4"
  data-testid="override-editor"
  onsubmit={(event) => {
    event.preventDefault();
    save();
  }}
>
  <h2 class="text-lg font-semibold">
    {readonly
      ? 'Team record override 🔒'
      : override === undefined
        ? 'New record override'
        : 'Edit record override'}
  </h2>
  {#if readonly}
    <p class="text-xs text-stone-500" data-testid="team-readonly">
      From the team config: read-only. Turn it off for yourself in the list, or duplicate it to edit
      a copy.
    </p>
  {/if}
  <fieldset class="flex flex-col gap-4" disabled={readonly}>
    <label class="flex flex-col gap-1 text-sm">
      <span class="font-medium">Name</span>
      <input
        class={input}
        placeholder={generatedOverrideName(draft)}
        data-testid="override-name"
        bind:value={draft.name}
      />
    </label>

    <label class="flex flex-col gap-1 text-sm">
      <span class="font-medium">Sites</span>
      <textarea
        class={`${input} font-mono`}
        rows="2"
        placeholder="one host pattern per line, e.g. *.example.com; blank = global"
        data-testid="override-sites"
        bind:value={sitesText}></textarea>
    </label>

    <label class="flex flex-col gap-1 text-sm">
      <span class="font-medium">Record key</span>
      <select class={input} data-testid="override-key" bind:value={draft.key}>
        {#each OVERRIDE_KEYS as key (key)}
          <option value={key}>{key}</option>
        {/each}
      </select>
    </label>

    <label class="flex flex-col gap-1 text-sm">
      <span class="font-medium">Value template</span>
      <input
        class={`${input} font-mono`}
        placeholder="me+&#123;seed&#125;@company.com"
        data-testid="override-template"
        bind:value={draft.template}
      />
      {#each issues.filter((issue) => issue.path !== 'sites') as issue (issue.message)}
        <p class="text-xs text-red-700" data-testid="override-error" data-path={issue.path}>
          ✕ {issue.message}
        </p>
      {/each}
    </label>
    <p class="font-mono text-xs text-stone-500">{PLACEHOLDERS.join(' ')}</p>
    <p class="text-xs text-stone-500">
      Every field, frame and same-person fill reads this value. Per key, the first enabled override
      in the list wins.
    </p>

    <div class="rounded border border-stone-200 bg-white p-3 text-xs" data-testid="override-sample">
      <div class="mb-1 font-medium">Sample</div>
      <div class="flex gap-2">
        <span class="w-6 text-stone-500">JA</span>
        <span class="font-mono break-all" data-testid="override-sample-ja">{sample('ja')}</span>
      </div>
      <div class="flex gap-2">
        <span class="w-6 text-stone-500">EN</span>
        <span class="font-mono break-all" data-testid="override-sample-en">{sample('en')}</span>
      </div>
    </div>
  </fieldset>

  <div class="flex items-center gap-2">
    {#if readonly}
      <button
        type="button"
        class="rounded bg-stone-900 px-3 py-1 text-sm text-white"
        data-testid="override-duplicate"
        onclick={() => {
          onduplicate?.(draft.id);
        }}
      >
        Duplicate to personal
      </button>
    {:else}
      <button
        type="submit"
        class="rounded bg-stone-900 px-3 py-1 text-sm text-white"
        data-testid="override-save"
      >
        Save
      </button>
    {/if}
    <button
      type="button"
      class="rounded border border-stone-300 bg-white px-3 py-1 text-sm"
      onclick={copy}
    >
      Copy as JSON
    </button>
    {#if override !== undefined && !readonly}
      <button
        type="button"
        class="ml-auto rounded border border-red-300 bg-white px-3 py-1 text-sm text-red-700"
        data-testid="override-delete"
        onclick={() => {
          ondelete(draft.id);
        }}
      >
        Delete
      </button>
    {/if}
  </div>
  {#if notice}<p class="text-xs text-emerald-700" data-testid="override-notice">{notice}</p>{/if}
</form>
