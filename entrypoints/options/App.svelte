<script lang="ts">
  import { onMount } from 'svelte';
  import { describeAction, displayName, type FieldRule } from '../../src/shared/rules';
  import PasteRule from './PasteRule.svelte';
  import RuleEditor from './RuleEditor.svelte';
  import Toggle from './Toggle.svelte';
  import { rulesStore } from './rules.svelte';

  type Page = 'sites' | 'team' | 'settings' | 'origins' | 'tools';
  type View = { kind: 'rules' } | { kind: 'page'; page: Page };

  const PAGES: readonly (readonly [Page, string])[] = [
    ['sites', 'Sites'],
    ['team', 'Team config'],
    ['settings', 'Settings'],
    ['origins', 'Granted origins'],
    ['tools', 'Tools'],
  ];

  let view = $state<View>({ kind: 'rules' });
  /** The rule open in the editor: a saved rule's id, or a new rule's id. */
  let selected = $state<{ id: string; isNew: boolean } | undefined>(undefined);
  let dragging = $state<string | undefined>(undefined);
  let dropAt = $state<number | undefined>(undefined);

  const selectedRule = $derived(
    selected === undefined ? undefined : rulesStore.rules.find((r) => r.id === selected?.id),
  );

  onMount(() => {
    void rulesStore.load();
  });

  function matcherSummary({ match }: FieldRule): string {
    return [match.selector, match.label, match.name]
      .filter((part) => part !== undefined)
      .join(' · ');
  }

  function create(): void {
    selected = { id: crypto.randomUUID(), isNew: true };
  }

  function save(rule: FieldRule): void {
    selected = { id: rule.id, isNew: false };
    void rulesStore.upsert(rule);
  }

  function remove(id: string): void {
    selected = undefined;
    void rulesStore.remove(id);
  }

  function paste(rule: FieldRule): void {
    void rulesStore.paste(rule).then((id) => {
      selected = { id, isNew: false };
    });
  }

  function toggler(id: string): (on: boolean) => void {
    return (on) => void rulesStore.setEnabled(id, on);
  }

  function drop(index: number): void {
    const id = dragging;
    dragging = undefined;
    dropAt = undefined;
    if (id === undefined) return;
    const from = rulesStore.rules.findIndex((r) => r.id === id);
    // Dropping below itself shifts the target up by one once the rule is lifted out.
    void rulesStore.move(id, from < index ? index - 1 : index);
  }

  const navButton = 'w-full truncate rounded px-2 py-1 text-left text-sm';
</script>

<div class="flex h-screen overflow-hidden bg-white text-stone-900">
  <nav
    class="flex w-60 shrink-0 flex-col gap-4 overflow-y-auto border-r border-stone-200 bg-stone-100 p-3"
  >
    <div class="text-lg font-semibold">Fake Filler</div>
    <div class="flex flex-col gap-0.5">
      <button
        type="button"
        class={[navButton, view.kind === 'rules' && 'bg-white font-medium shadow-sm']}
        data-testid="nav-rules"
        onclick={() => (view = { kind: 'rules' })}
      >
        All rules
      </button>
    </div>
    <div class="flex flex-col gap-0.5">
      {#each PAGES as [page, label] (page)}
        <button
          type="button"
          class={[
            navButton,
            view.kind === 'page' && view.page === page && 'bg-white font-medium shadow-sm',
          ]}
          onclick={() => (view = { kind: 'page', page })}
        >
          {label}
        </button>
      {/each}
    </div>
  </nav>

  {#if view.kind === 'page'}
    {@const page = view.page}
    <main class="flex-1 overflow-y-auto p-8">
      <h2 class="mb-4 text-lg font-semibold">{PAGES.find(([p]) => p === page)?.[1]}</h2>
      <p class="text-sm text-stone-500">Coming in a later release.</p>
    </main>
  {:else}
    <section class="flex w-md shrink-0 flex-col border-r border-stone-200">
      <div class="flex items-center gap-1 border-b border-stone-200 p-2">
        <span class="rounded bg-stone-900 px-2 py-1 text-sm text-white">Field rules</span>
        <span class="flex-1"></span>
        <PasteRule onpaste={paste} />
        <button
          type="button"
          class="rounded bg-stone-900 px-2 py-1 text-sm text-white"
          title="New rule"
          data-testid="new-rule"
          onclick={create}
        >
          +
        </button>
      </div>
      {#if rulesStore.error}
        <p class="border-b border-red-200 bg-red-50 p-2 text-xs text-red-800">
          {rulesStore.error}
        </p>
      {/if}
      <div class="flex-1 overflow-y-auto">
        <div
          class="sticky top-0 z-10 flex items-center gap-2 border-y border-stone-200 bg-stone-100 px-3 py-1 text-xs text-stone-500"
        >
          <span class="font-mono">1</span><span class="tracking-wide uppercase">global</span>
          <span class="rounded bg-sky-100 px-1 text-sky-800">mine</span>
          <span class="ml-auto">{rulesStore.rules.length}</span>
        </div>
        <ul data-testid="rule-list">
          {#each rulesStore.rules as rule, index (rule.id)}
            <li
              draggable="true"
              class={[
                'flex cursor-pointer items-start gap-2 border-b border-stone-100 px-3 py-2',
                selected?.id === rule.id
                  ? 'bg-sky-50 ring-1 ring-sky-300 ring-inset'
                  : 'hover:bg-stone-50',
                !rule.enabled && 'opacity-50',
                dropAt === index && 'border-t-2 border-t-sky-500',
              ]}
              data-testid="rule-row"
              data-rule-id={rule.id}
              ondragstart={(event) => {
                dragging = rule.id;
                event.dataTransfer?.setData('text/plain', rule.id);
              }}
              ondragover={(event) => {
                event.preventDefault();
                dropAt = index;
              }}
              ondragend={() => {
                dragging = undefined;
                dropAt = undefined;
              }}
              ondrop={(event) => {
                event.preventDefault();
                drop(index);
              }}
            >
              <span class="w-3 pt-0.5 text-xs text-stone-300">⋮</span>
              <button
                type="button"
                class="min-w-0 flex-1 text-left"
                onclick={() => (selected = { id: rule.id, isNew: false })}
              >
                <span class="block truncate text-sm font-medium" data-testid="rule-row-name">
                  {displayName(rule)}
                </span>
                <span class="block truncate font-mono text-xs text-stone-500">
                  {matcherSummary(rule)} → {describeAction(rule.action)}
                </span>
              </button>
              <Toggle on={rule.enabled} label="Enabled" onchange={toggler(rule.id)} />
            </li>
          {:else}
            <li class="px-3 py-2 text-xs text-stone-400">
              {rulesStore.loaded ? 'No rules yet. Use + to add one.' : 'Loading…'}
            </li>
          {/each}
          {#if rulesStore.rules.length > 0}
            <li
              class={['h-8', dropAt === rulesStore.rules.length && 'border-t-2 border-t-sky-500']}
              ondragover={(event) => {
                event.preventDefault();
                dropAt = rulesStore.rules.length;
              }}
              ondrop={(event) => {
                event.preventDefault();
                drop(rulesStore.rules.length);
              }}
            ></li>
          {/if}
        </ul>
      </div>
    </section>

    <main class="flex-1 overflow-y-auto bg-stone-50 p-6">
      {#if selected !== undefined && (selected.isNew || selectedRule !== undefined)}
        {#key selected.id}
          <div class="max-w-xl">
            <RuleEditor rule={selectedRule} newId={selected.id} onsave={save} ondelete={remove} />
          </div>
        {/key}
      {:else}
        <div
          class="flex h-full items-center justify-center text-sm text-stone-400"
          data-testid="editor-empty"
        >
          Select a rule
        </div>
      {/if}
    </main>
  {/if}
</div>
