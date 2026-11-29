<script lang="ts">
  import { browser } from 'wxt/browser';
  import { generate } from '../../src/generate';
  import {
    DEFAULT_EXPORT_NAME,
    diffTeam,
    exportConfig,
    isStale,
    parseConfigFile,
    personalIdsInFile,
    teamLayerOf,
    type ConfigFile,
    type ItemDiff,
    type TeamDiff,
  } from '../../src/shared/team';
  import { rulesStore } from './rules.svelte';

  /** Fixed people an email override must render a valid email for, as in the editors. */
  const SAMPLE_SEED = 20261129;
  const today = new Date();
  const samples = [
    generate({ seed: SAMPLE_SEED, locale: 'en', clock: () => today }),
    generate({ seed: SAMPLE_SEED, locale: 'ja', clock: () => today }),
  ];

  interface Preview {
    file: ConfigFile;
    hash: string;
    diff: TeamDiff;
    /** The user's own rules and overrides the file now carries (matched by id). */
    mine: string[];
  }

  const team = $derived(rulesStore.team);
  let pasted = $state('');
  let pasteOpen = $state(false);
  let errors = $state<string[]>([]);
  // Raw: the parsed file goes to storage as is, and a deep proxy would not survive the copy.
  let preview = $state.raw<Preview | undefined>(undefined);
  let removeMine = $state(true);
  let notice = $state<string | undefined>(undefined);

  function check(json: string): void {
    notice = undefined;
    preview = undefined;
    const parsed = parseConfigFile(json, { samples, today });
    if (!parsed.ok) {
      errors = parsed.errors;
      return;
    }
    errors = [];
    const mine = personalIdsInFile(rulesStore.config, parsed.file);
    preview = {
      file: parsed.file,
      hash: parsed.hash,
      diff: diffTeam(rulesStore.team, parsed.file),
      mine,
    };
    removeMine = mine.length > 0;
  }

  function pick(event: Event & { currentTarget: HTMLInputElement }): void {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (file === undefined) return;
    file
      .text()
      .then(check)
      .catch((error: unknown) => {
        errors = [`Could not read ${file.name}: ${String(error)}`];
      })
      .finally(() => {
        // The same file can be picked again after an edit.
        input.value = '';
      });
  }

  function confirm(): void {
    if (preview === undefined) return;
    const { file, hash, mine } = preview;
    void rulesStore.importTeam(
      teamLayerOf(file, hash, new Date().toISOString()),
      removeMine ? mine : [],
    );
    preview = undefined;
    pasted = '';
    pasteOpen = false;
    notice = `Imported “${file.name}”.`;
  }

  function remove(): void {
    void rulesStore.removeTeam();
    notice = 'Team config removed.';
  }

  /** Only http(s) sources open: the link is never fetched, just shown in a tab. */
  function openSource(source: string): void {
    if (!/^https?:\/\//i.test(source)) {
      notice = `Not a web address: ${source}`;
      return;
    }
    browser.tabs.create({ url: source }).catch((error: unknown) => {
      notice = `Could not open the source: ${String(error)}`;
    });
  }

  // ---- export
  let exportTeam = $state(true);
  let exportMine = $state(true);
  let exportSettings = $state(true);
  let exportName = $state('');
  const defaultName = $derived(team?.name ?? DEFAULT_EXPORT_NAME);
  const nothingToExport = $derived(!exportTeam && !exportMine && !exportSettings);

  function download(): void {
    const name = exportName.trim();
    const file = exportConfig(
      rulesStore.config,
      {
        team: exportTeam,
        mine: exportMine,
        settings: exportSettings,
        ...(name === '' ? {} : { name }),
      },
      new Date(),
    );
    const blob = new Blob([`${JSON.stringify(file, null, 2)}\n`], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'form-filler.config.json';
    link.click();
    URL.revokeObjectURL(url);
    notice = `Exported “${file.name}”.`;
  }

  function dateOf(iso: string): string {
    return Number.isNaN(Date.parse(iso)) ? iso : iso.slice(0, 10);
  }

  function counts(diff: ItemDiff): string {
    return `+${String(diff.added.length)} −${String(diff.removed.length)} ~${String(diff.changed.length)}`;
  }

  const button = 'rounded border border-stone-300 bg-white px-3 py-1 text-sm';
  const primary = 'rounded bg-stone-900 px-3 py-1 text-sm text-white';
</script>

{#snippet itemDiff(label: string, diff: ItemDiff, testid: string)}
  <div data-testid={testid}>
    <p class="font-medium">{label} <span class="font-mono text-stone-500">{counts(diff)}</span></p>
    <ul class="font-mono text-xs">
      {#each diff.added as name, index (`+${String(index)}`)}
        <li class="text-emerald-700">+ {name}</li>
      {/each}
      {#each diff.removed as name, index (`-${String(index)}`)}
        <li class="text-red-700">− {name}</li>
      {/each}
      {#each diff.changed as name, index (`~${String(index)}`)}
        <li class="text-amber-700">~ {name}</li>
      {/each}
    </ul>
  </div>
{/snippet}

<div class="flex max-w-2xl flex-col gap-6">
  {#if rulesStore.error}<p class="text-xs text-red-700">{rulesStore.error}</p>{/if}

  {#if team === null}
    <p class="text-sm text-stone-500" data-testid="team-none">
      No team config. Import your team’s <span class="font-mono">form-filler.config.json</span> to get
      its rules, overrides and setting defaults beneath your own.
    </p>
  {:else}
    <section class="flex flex-col gap-2 rounded border border-stone-200 p-3">
      <div class="flex flex-wrap items-center gap-2 text-sm" data-testid="team-header">
        <span class="font-medium">Team: {team.name}</span>
        <span class="text-stone-500">· exported {dateOf(team.exportedAt)}</span>
        <span class="font-mono text-stone-500">· {team.hash}</span>
        {#if isStale(team.exportedAt, today)}
          <span class="text-xs text-stone-400" data-testid="team-stale">may be outdated</span>
        {/if}
      </div>
      <p class="text-xs text-stone-500">
        {team.rules.length} field {team.rules.length === 1 ? 'rule' : 'rules'} ·
        {team.overrides.length}
        {team.overrides.length === 1 ? 'override' : 'overrides'} · imported {dateOf(
          team.importedAt,
        )}
      </p>
      <div class="flex items-center gap-2">
        {#if team.source !== undefined}
          {@const source = team.source}
          <button
            type="button"
            class={button}
            data-testid="team-source"
            onclick={() => {
              openSource(source);
            }}
          >
            Open source ↗
          </button>
        {/if}
        <button
          type="button"
          class="ml-auto rounded border border-red-300 bg-white px-3 py-1 text-sm text-red-700"
          data-testid="team-remove"
          onclick={remove}
        >
          Remove team config
        </button>
      </div>
    </section>
  {/if}

  <section class="flex flex-col gap-3">
    <h3 class="text-sm font-semibold">{team === null ? 'Import' : 'Re-import'}</h3>
    <div class="flex items-center gap-2">
      <label class={`${button} cursor-pointer`}>
        Choose file…
        <input
          type="file"
          accept=".json,application/json"
          class="hidden"
          data-testid="team-file"
          onchange={pick}
        />
      </label>
      <button
        type="button"
        class={button}
        data-testid="team-paste-open"
        onclick={() => (pasteOpen = !pasteOpen)}
      >
        Paste JSON
      </button>
    </div>
    {#if pasteOpen}
      <textarea
        class="w-full rounded border border-stone-300 bg-white px-2 py-1 font-mono text-xs"
        rows="8"
        placeholder={'{ "format": "form-filler-config", … }'}
        data-testid="team-paste"
        bind:value={pasted}></textarea>
      <div>
        <button
          type="button"
          class={primary}
          data-testid="team-paste-check"
          onclick={() => {
            check(pasted);
          }}
        >
          Check
        </button>
      </div>
    {/if}

    {#if errors.length > 0}
      <div class="rounded bg-red-50 p-2 text-xs text-red-800" data-testid="team-errors">
        <p class="mb-1 font-medium">Not imported: fix these and try again.</p>
        <ul class="font-mono">
          {#each errors as error, index (index)}
            <li data-testid="team-error">{error}</li>
          {/each}
        </ul>
      </div>
    {/if}

    {#if preview !== undefined}
      {@const { diff, file, mine } = preview}
      <div
        class="flex flex-col gap-3 rounded border border-sky-200 bg-sky-50 p-3 text-sm"
        data-testid="team-preview"
      >
        <p>
          <span class="font-medium">{file.name}</span>
          <span class="text-stone-500">· exported {dateOf(file.exportedAt)} · {preview.hash}</span>
        </p>
        {@render itemDiff('Field rules', diff.rules, 'team-diff-rules')}
        {@render itemDiff('Overrides', diff.overrides, 'team-diff-overrides')}
        <div data-testid="team-diff-settings">
          <p class="font-medium">Settings</p>
          {#if diff.settings.length === 0}
            <p class="text-xs text-stone-500">No changes.</p>
          {:else}
            <ul class="font-mono text-xs">
              {#each diff.settings as change (change)}<li>{change}</li>{/each}
            </ul>
          {/if}
        </div>
        {#if mine.length > 0}
          <label class="flex items-center gap-2 text-xs">
            <input type="checkbox" data-testid="team-remove-mine" bind:checked={removeMine} />
            {mine.length} of your {mine.length === 1 ? 'rules is' : 'rules are'} now in the team config
            — remove from mine?
          </label>
        {/if}
        <div class="flex gap-2">
          <button type="button" class={primary} data-testid="team-confirm" onclick={confirm}>
            {team === null ? 'Import' : 'Replace team config'}
          </button>
          <button type="button" class={button} onclick={() => (preview = undefined)}>
            Cancel
          </button>
        </div>
      </div>
    {/if}
  </section>

  <section class="flex flex-col gap-3" data-testid="team-export">
    <h3 class="text-sm font-semibold">Export</h3>
    <p class="text-xs text-stone-500">
      One file in evaluation order, for the team repo — or, with only “mine”, a personal backup.
    </p>
    <div class="flex flex-wrap gap-4 text-sm">
      <label class="flex items-center gap-2">
        <input
          type="checkbox"
          data-testid="export-team"
          disabled={team === null}
          bind:checked={exportTeam}
        />
        Team layer
      </label>
      <label class="flex items-center gap-2">
        <input type="checkbox" data-testid="export-mine" bind:checked={exportMine} />
        Mine
      </label>
      <label class="flex items-center gap-2">
        <input type="checkbox" data-testid="export-settings" bind:checked={exportSettings} />
        Settings
      </label>
    </div>
    <label class="flex items-center gap-2 text-sm">
      Name
      <input
        class="rounded border border-stone-300 bg-white px-2 py-1 text-sm"
        placeholder={defaultName}
        data-testid="export-name"
        bind:value={exportName}
      />
    </label>
    <div>
      <button
        type="button"
        class={primary}
        data-testid="export-download"
        disabled={nothingToExport}
        onclick={download}
      >
        Download
      </button>
    </div>
    {#if notice}<p class="text-xs text-emerald-700" data-testid="team-notice">{notice}</p>{/if}
  </section>
</div>
