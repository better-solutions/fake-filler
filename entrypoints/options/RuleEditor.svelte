<script lang="ts">
  import { generate } from '../../src/generate';
  import {
    ACTION_KINDS,
    RULE_FIELD_TYPES,
    draftOf,
    emptyDraft,
    ruleOf,
    sampleOf,
    type RuleDraft,
  } from '../../src/options/draft';
  import { FieldTypeSchema } from '../../src/shared/field-type';
  import {
    PLACEHOLDERS,
    applicableFormats,
    generatedName,
    ruleToJson,
    validateRule,
    type FieldRule,
    type RuleIssue,
  } from '../../src/shared/rules';
  import { validateSites } from '../../src/shared/sites';
  import * as v from 'valibot';

  let {
    rule,
    newId,
    defaultSites = [],
    onsave,
    ondelete,
    onduplicate,
  }: {
    /** The saved rule being edited; unset for a new one. */
    rule: FieldRule | undefined;
    /** The id a new rule gets. */
    newId: string;
    /** The sites a new rule starts with: the selected site's host, if any. */
    defaultSites?: readonly string[];
    onsave: (rule: FieldRule) => void;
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

  // The draft starts from the rule it was opened with; the parent re-keys the editor per rule.
  // svelte-ignore state_referenced_locally
  let draft = $state<RuleDraft>(
    rule === undefined ? emptyDraft(newId, defaultSites) : draftOf(rule),
  );
  let issues = $state<RuleIssue[]>([]);
  let notice = $state<string | undefined>(undefined);

  const built = $derived(ruleOf(draft));
  const formats = $derived(applicableFormats(draft.fieldType));
  const placeholderName = $derived(built.ok ? generatedName(built.rule) : 'matcher → action');

  /** The issue at `path`; `action.format` also collects its options' issues. */
  function issueAt(path: string): string | undefined {
    const within = path === 'action.format' ? `${path}.` : undefined;
    return issues.find(
      (issue) => issue.path === path || (within !== undefined && issue.path.startsWith(within)),
    )?.message;
  }

  function save(): void {
    if (readonly) return;
    notice = undefined;
    if (!built.ok) {
      issues = [{ path: built.path, message: built.message }];
      return;
    }
    issues = [...validateSites(built.rule.sites ?? []), ...validateRule(built.rule)];
    if (issues.length > 0) return;
    onsave(built.rule);
    notice = 'Saved.';
  }

  async function copy(): Promise<void> {
    if (!built.ok) return;
    try {
      await navigator.clipboard.writeText(ruleToJson(built.rule));
      notice = 'Copied as JSON.';
    } catch (error) {
      notice = `Could not copy: ${String(error)}`;
    }
  }

  function sample(locale: 'en' | 'ja'): string {
    return built.ok ? sampleOf(built.rule, samples[locale], today) : '—';
  }

  const input = 'w-full rounded border border-stone-300 bg-white px-2 py-1 text-sm';
  const mono = `${input} font-mono`;
</script>

{#snippet error(path: string)}
  {@const message = issueAt(path)}
  {#if message !== undefined}
    <p class="mt-1 text-xs text-red-700" data-testid="rule-error" data-path={path}>
      ✕ {message}
    </p>
  {/if}
{/snippet}

<form
  class="flex flex-col gap-4"
  data-testid="rule-editor"
  onsubmit={(event) => {
    event.preventDefault();
    save();
  }}
>
  <h2 class="text-lg font-semibold">
    {readonly ? 'Team field rule 🔒' : rule === undefined ? 'New field rule' : 'Edit field rule'}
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
        placeholder={placeholderName}
        data-testid="rule-name"
        bind:value={draft.name}
      />
    </label>

    <label class="flex flex-col gap-1 text-sm">
      <span class="font-medium">Sites</span>
      <textarea
        class={mono}
        rows="2"
        placeholder="one host pattern per line, e.g. *.example.com; blank = global"
        data-testid="rule-sites"
        bind:value={draft.sites}></textarea>
      {@render error('sites')}
    </label>

    <fieldset class="flex flex-col gap-2 rounded border border-stone-200 p-3">
      <legend class="px-1 text-sm font-medium">Match (every condition set must hold)</legend>
      <label class="flex flex-col gap-1 text-xs">
        <span>Selector</span>
        <input
          class={mono}
          placeholder="input[name=email]"
          data-testid="rule-selector"
          bind:value={draft.selector}
        />
        {@render error('match.selector')}
      </label>
      <label class="flex flex-col gap-1 text-xs">
        <span>Label</span>
        <input
          class={mono}
          placeholder="email, or /^e-?mail$/"
          data-testid="rule-label"
          bind:value={draft.label}
        />
        {@render error('match.label')}
      </label>
      <label class="flex flex-col gap-1 text-xs">
        <span>Name / id</span>
        <input
          class={mono}
          placeholder="user_email"
          data-testid="rule-name-match"
          bind:value={draft.nameMatch}
        />
        {@render error('match.name')}
      </label>
      <p class="text-xs text-stone-500">Plain text: contains (normalised). /…/: regex, any case.</p>
      {@render error('match')}
    </fieldset>

    <fieldset class="flex flex-col gap-2 rounded border border-stone-200 p-3">
      <legend class="px-1 text-sm font-medium">Action</legend>
      <div class="flex gap-1">
        {#each ACTION_KINDS as kind (kind)}
          <button
            type="button"
            class={[
              'rounded px-2 py-1 text-sm',
              draft.action === kind
                ? 'bg-stone-900 text-white'
                : 'border border-stone-300 bg-white',
            ]}
            data-testid={`rule-action-${kind}`}
            onclick={() => (draft.action = kind)}
          >
            {kind === 'type' ? 'Force type' : kind === 'value' ? 'Value template' : 'Skip'}
          </button>
        {/each}
      </div>

      {#if draft.action === 'type'}
        <div class="grid grid-cols-2 gap-2 text-xs">
          <label class="flex flex-col gap-1">
            <span>Field type</span>
            <select
              class={input}
              data-testid="rule-field-type"
              value={draft.fieldType}
              onchange={(event) => {
                const parsed = v.safeParse(FieldTypeSchema, event.currentTarget.value);
                if (parsed.success) draft.fieldType = parsed.output;
              }}
            >
              {#each RULE_FIELD_TYPES as type (type)}
                <option value={type}>{type}</option>
              {/each}
            </select>
          </label>
          <label class="flex flex-col gap-1">
            <span>Part</span>
            <select class={input} data-testid="rule-part" bind:value={draft.part}>
              <option value="">whole value</option>
              {#if draft.fieldType === 'birthdate'}
                <option value="year">year</option>
                <option value="month">month</option>
                <option value="day">day</option>
              {:else}
                <option value="slice">part … of …</option>
              {/if}
            </select>
          </label>
          {#if draft.part === 'slice'}
            <label class="flex flex-col gap-1">
              <span>Part #</span>
              <input class={input} inputmode="numeric" bind:value={draft.partIndex} />
            </label>
            <label class="flex flex-col gap-1">
              <span>of</span>
              <input class={input} inputmode="numeric" bind:value={draft.partOf} />
            </label>
          {/if}
          {#if formats.includes('script')}
            <label class="flex flex-col gap-1">
              <span>Script</span>
              <select class={input} bind:value={draft.script}>
                <option value="">auto</option>
                <option value="katakana">katakana</option>
                <option value="hiragana">hiragana</option>
              </select>
            </label>
          {/if}
          {#if formats.includes('width')}
            <label class="flex flex-col gap-1">
              <span>Width</span>
              <select class={input} bind:value={draft.width}>
                <option value="">auto</option>
                <option value="full">full</option>
                <option value="half">half</option>
              </select>
            </label>
          {/if}
          {#if formats.includes('hyphens')}
            <label class="flex flex-col gap-1">
              <span>Hyphens</span>
              <select class={input} bind:value={draft.hyphens}>
                <option value="">auto</option>
                <option value="on">on</option>
                <option value="off">off</option>
              </select>
            </label>
          {/if}
          {#if formats.includes('date')}
            <label class="flex flex-col gap-1">
              <span>Date pattern</span>
              <input class={mono} placeholder="yyyy/mm/dd" bind:value={draft.date} />
            </label>
          {/if}
        </div>
        {@render error('action.part')}
        {@render error('action.format')}
      {:else if draft.action === 'value'}
        <label class="flex flex-col gap-1 text-xs">
          <span>Template</span>
          <input
            class={mono}
            placeholder="me+&#123;seed&#125;@company.com"
            data-testid="rule-template"
            bind:value={draft.template}
          />
          {@render error('action.template')}
        </label>
        <p class="font-mono text-xs text-stone-500">{PLACEHOLDERS.join(' ')}</p>
        <p class="text-xs text-stone-500">Kanji and kana render empty for EN.</p>
      {:else}
        <p class="text-xs text-stone-500">Matching fields are left untouched.</p>
      {/if}
    </fieldset>

    <div class="rounded border border-stone-200 bg-white p-3 text-xs" data-testid="rule-sample">
      <div class="mb-1 font-medium">Sample</div>
      <div class="flex gap-2">
        <span class="w-6 text-stone-500">JA</span>
        <span class="font-mono break-all" data-testid="rule-sample-ja">{sample('ja')}</span>
      </div>
      <div class="flex gap-2">
        <span class="w-6 text-stone-500">EN</span>
        <span class="font-mono break-all" data-testid="rule-sample-en">{sample('en')}</span>
      </div>
    </div>
  </fieldset>

  <div class="flex items-center gap-2">
    {#if readonly}
      <button
        type="button"
        class="rounded bg-stone-900 px-3 py-1 text-sm text-white"
        data-testid="rule-duplicate"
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
        data-testid="rule-save"
      >
        Save
      </button>
    {/if}
    <button
      type="button"
      class="rounded border border-stone-300 bg-white px-3 py-1 text-sm"
      data-testid="rule-copy"
      onclick={copy}
    >
      Copy as JSON
    </button>
    {#if rule !== undefined && !readonly}
      <button
        type="button"
        class="ml-auto rounded border border-red-300 bg-white px-3 py-1 text-sm text-red-700"
        data-testid="rule-delete"
        onclick={() => {
          ondelete(draft.id);
        }}
      >
        Delete
      </button>
    {/if}
  </div>
  {#if notice}<p class="text-xs text-emerald-700" data-testid="rule-notice">{notice}</p>{/if}
</form>
