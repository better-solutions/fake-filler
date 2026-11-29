<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { browser } from 'wxt/browser';
  import { grantPatterns } from '../../src/shared/frames';
  import { LOCALES } from '../../src/shared/locale';
  import {
    describeAction,
    displayName,
    parseRuleJson,
    type FieldRule,
  } from '../../src/shared/rules';
  import {
    displayOverrideName,
    parseOverrideJson,
    shadowedOverrides,
    type RecordOverride,
  } from '../../src/shared/overrides';
  import { defaultLocaleOf, siteLocaleOf } from '../../src/shared/settings';
  import {
    effectiveOverrides,
    effectiveSettings,
    siteLocaleSource,
    type Layer,
  } from '../../src/shared/team';
  import {
    isSiteScoped,
    orderForOrigin,
    originOfInput,
    originsOfGrants,
    revocableOrigins,
    siteItemsFor,
    hostOf,
  } from '../../src/shared/sites';
  import GrantedOrigins from './GrantedOrigins.svelte';
  import SettingsPage from './SettingsPage.svelte';
  import SourceBadge from './SourceBadge.svelte';
  import TeamPage from './TeamPage.svelte';
  import OverrideEditor from './OverrideEditor.svelte';
  import PasteRule from './PasteRule.svelte';
  import RuleEditor from './RuleEditor.svelte';
  import Toggle from './Toggle.svelte';
  import { rulesStore } from './rules.svelte';

  type Page = 'team' | 'settings' | 'origins' | 'tools';
  type View = { kind: 'rules' } | { kind: 'page'; page: Page };
  type Item = FieldRule | RecordOverride;

  const PAGES: readonly (readonly [Page, string])[] = [
    ['team', 'Team config'],
    ['settings', 'Settings'],
    ['origins', 'Granted origins'],
    ['tools', 'Tools'],
  ];

  /** The origin the popup linked to (`?origin=`), selected on open. */
  const linked = originOfInput(new URLSearchParams(location.search).get('origin') ?? '');

  let view = $state<View>({ kind: 'rules' });
  /** The selected site: the list shows its site rules, then the global ones collapsed. */
  let site = $state<string | undefined>(linked);
  /** Which list the middle pane shows: overrides are a separate list, evaluated per key. */
  let tab = $state<'rules' | 'overrides'>('rules');
  /** The rule open in the editor: a saved rule's id, or a new rule's id. */
  let selected = $state<{ id: string; isNew: boolean } | undefined>(undefined);
  let dragging = $state<{ id: string; site: boolean } | undefined>(undefined);
  /** Where a drop would land: before an item's id, or at a tier's end. */
  let dropAt = $state<string | undefined>(undefined);
  let globalsOpen = $state(false);
  let granted = $state<string[]>([]);
  /** Runtime grants only, for the Granted origins page. */
  let revocable = $state<string[]>([]);
  let revokeError = $state<string | undefined>(undefined);
  let typed = $state<string[]>([]);
  let originInput = $state('');
  let originError = $state<string | undefined>(undefined);
  let access = $state<'full' | 'activeTab' | undefined>(undefined);

  const list: readonly Item[] = $derived(tab === 'rules' ? rulesStore.rules : rulesStore.overrides);
  /** The team layer's items of the shown kind: read-only rows after the user's own in each tier. */
  const teamList: readonly Item[] = $derived(
    rulesStore.team === null
      ? []
      : tab === 'rules'
        ? rulesStore.team.rules
        : rulesStore.team.overrides,
  );
  const siteItems = (items: readonly Item[]): Item[] =>
    site === undefined ? items.filter((item) => isSiteScoped(item)) : siteItemsFor(items, site);
  const globalItems = (items: readonly Item[]): Item[] =>
    items.filter((item) => !isSiteScoped(item));
  /** Tier 1: every site rule, or with a site selected, the ones that run there. */
  const siteTier = $derived(siteItems(list));
  const globalTier = $derived(globalItems(list));
  const teamSiteTier = $derived(siteItems(teamList));
  const teamGlobalTier = $derived(globalItems(teamList));
  const globalCount = $derived(globalTier.length + teamGlobalTier.length);
  const siteOrigins = $derived(
    [
      ...new Set([
        ...granted,
        ...Object.keys(rulesStore.settings.siteLocales ?? {}),
        ...(linked === undefined ? [] : [linked]),
        ...typed,
      ]),
    ].sort(),
  );

  const selectedRule = $derived(
    selected === undefined ? undefined : rulesStore.rules.find((r) => r.id === selected?.id),
  );
  const selectedOverride = $derived(
    selected === undefined ? undefined : rulesStore.overrides.find((o) => o.id === selected?.id),
  );
  /** The selected team item, shown read-only; the user's own item wins a shared id. */
  const selectedTeamRule = $derived(
    selected === undefined || selectedRule !== undefined
      ? undefined
      : rulesStore.team?.rules.find((r) => r.id === selected?.id),
  );
  const selectedTeamOverride = $derived(
    selected === undefined || selectedOverride !== undefined
      ? undefined
      : rulesStore.team?.overrides.find((o) => o.id === selected?.id),
  );
  /**
   * Which override shadows each one (by id), in evaluation order: on the
   * selected site, else among the global overrides. With a team layer, the
   * winner's layer is named.
   */
  const shadowedBy = $derived(
    new Map(
      shadowedOverrides(
        rulesStore.team === null
          ? site === undefined
            ? rulesStore.overrides.filter((o) => !isSiteScoped(o))
            : orderForOrigin(rulesStore.overrides, site)
          : effectiveOverrides(rulesStore.config, site),
      ).map((s) => [s.id, s.byLayer === undefined ? `“${s.by}”` : `${s.byLayer} “${s.by}”`]),
    ),
  );
  const shownSettings = $derived(effectiveSettings(rulesStore.config));
  /** A new rule on a selected site starts scoped to its host. */
  const defaultSites = $derived(site === undefined ? [] : [hostOf(site)]);

  onMount(() => {
    void rulesStore.load();
    refreshGrants();
    browser.permissions.onAdded.addListener(refreshGrants);
    browser.permissions.onRemoved.addListener(refreshGrants);
    return () => {
      browser.permissions.onAdded.removeListener(refreshGrants);
      browser.permissions.onRemoved.removeListener(refreshGrants);
    };
  });

  function refreshGrants(): void {
    browser.permissions
      .getAll()
      .then(({ origins = [] }) => {
        granted = originsOfGrants(origins);
        revocable = revocableOrigins(origins, requiredPatterns());
        // A grant added or revoked may change the selected site's access.
        checkAccess(untrack(() => site));
      })
      .catch(() => {
        // No list: the Sites rail still shows saved and typed origins.
      });
  }

  /** The host patterns the manifest requires: always granted, never revocable. */
  function requiredPatterns(): string[] {
    const required: unknown = browser.runtime.getManifest().host_permissions;
    return Array.isArray(required)
      ? required.filter((item): item is string => typeof item === 'string')
      : [];
  }

  function revoke(origin: string): void {
    browser.permissions
      .remove({ origins: grantPatterns([origin]) })
      .then((removed) => {
        revokeError = removed ? undefined : `Could not revoke ${origin}`;
        refreshGrants();
      })
      .catch((error: unknown) => {
        revokeError = `Could not revoke ${origin}: ${String(error)}`;
      });
  }

  /** Bumped per access check, so only the latest one's answer is shown. */
  let accessCheck = 0;

  /** Whether the extension may fill `origin` without a click on the toolbar. */
  function checkAccess(origin: string | undefined): void {
    const check = ++accessCheck;
    access = undefined;
    if (origin === undefined) return;
    browser.permissions
      .contains({ origins: grantPatterns([origin]) })
      .then((full) => {
        if (check === accessCheck) access = full ? 'full' : 'activeTab';
      })
      .catch(() => {
        // Unknown: show no access line.
      });
  }

  $effect(() => {
    checkAccess(site);
  });

  function showRules(origin: string | undefined): void {
    view = { kind: 'rules' };
    site = origin;
    selected = undefined;
    globalsOpen = false;
  }

  function addOrigin(): void {
    const origin = originOfInput(originInput);
    if (origin === undefined) {
      originError = 'Not an origin';
      return;
    }
    originError = undefined;
    originInput = '';
    if (!typed.includes(origin)) typed = [...typed, origin];
    showRules(origin);
  }

  function showTab(next: 'rules' | 'overrides'): void {
    tab = next;
    selected = undefined;
  }

  function saveOverride(override: RecordOverride): void {
    selected = { id: override.id, isNew: false };
    void rulesStore.upsertOverride(override);
  }

  function parseRule(json: string): { ok: true; value: FieldRule } | { ok: false; error: string } {
    const parsed = parseRuleJson(json);
    return parsed.ok ? { ok: true, value: parsed.rule } : parsed;
  }

  function parseOverride(
    json: string,
  ): { ok: true; value: RecordOverride } | { ok: false; error: string } {
    const parsed = parseOverrideJson(json);
    return parsed.ok ? { ok: true, value: parsed.override } : parsed;
  }

  function pasteOverride(override: RecordOverride): void {
    // A pasted copy of an existing override gets its own id.
    const taken = rulesStore.overrides.some((o) => o.id === override.id);
    saveOverride(taken ? { ...override, id: crypto.randomUUID() } : override);
  }

  function removeOverride(id: string): void {
    selected = undefined;
    void rulesStore.removeOverride(id);
  }

  function rowName(item: Item): string {
    return 'key' in item ? displayOverrideName(item) : displayName(item);
  }

  function rowSummary(item: Item): string {
    if ('key' in item) return `${item.key} ← ${item.template}`;
    const { match } = item;
    const matcher = [match.selector, match.label, match.name]
      .filter((part) => part !== undefined)
      .join(' · ');
    return `${matcher} → ${describeAction(item.action)}`;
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

  function toggle(id: string, on: boolean): void {
    void (tab === 'rules' ? rulesStore.setEnabled(id, on) : rulesStore.setOverrideEnabled(id, on));
  }

  /** Copy a team item into the personal layer and open the copy. */
  function duplicate(id: string): void {
    void rulesStore.duplicate(id).then((copy) => {
      selected = { id: copy, isNew: false };
    });
  }

  /** Disable all / Enable all: the shown site rules only, never the global ones. */
  function setSiteTier(on: boolean): void {
    void rulesStore.setManyEnabled(new Set(siteTier.map((item) => item.id)), on);
  }

  /** Drop before `beforeId` (or at the tier's end); only within the dragged item's tier. */
  function drop(beforeId: string | undefined, siteDrop: boolean): void {
    const moving = dragging;
    dragging = undefined;
    dropAt = undefined;
    if (moving?.site !== siteDrop) return;
    void (tab === 'rules'
      ? rulesStore.move(moving.id, beforeId)
      : rulesStore.moveOverride(moving.id, beforeId));
  }

  const navButton = 'w-full truncate rounded px-2 py-1 text-left text-sm';
  const smallButton = 'rounded border border-stone-300 bg-white px-2 py-0.5 text-xs';
</script>

{#snippet row(item: Item, siteRow: boolean, layer: Layer)}
  {@const by = shadowedBy.get(item.id)}
  {@const team = layer === 'team'}
  {@const offForMe = team && rulesStore.disabledTeamIds.has(item.id)}
  <li
    draggable={team ? 'false' : 'true'}
    class={[
      'flex cursor-pointer items-start gap-2 border-b border-stone-100 px-3 py-2',
      selected?.id === item.id ? 'bg-sky-50 ring-1 ring-sky-300 ring-inset' : 'hover:bg-stone-50',
      (!item.enabled || offForMe) && 'opacity-50',
      dropAt === item.id && 'border-t-2 border-t-sky-500',
    ]}
    data-testid={tab === 'rules' ? 'rule-row' : 'override-row'}
    data-rule-id={item.id}
    data-layer={layer}
    ondragstart={(event) => {
      if (team) {
        event.preventDefault();
        return;
      }
      dragging = { id: item.id, site: siteRow };
      event.dataTransfer?.setData('text/plain', item.id);
    }}
    ondragover={(event) => {
      if (team || dragging?.site !== siteRow) return;
      event.preventDefault();
      dropAt = item.id;
    }}
    ondragend={() => {
      dragging = undefined;
      dropAt = undefined;
    }}
    ondrop={(event) => {
      if (team) return;
      event.preventDefault();
      drop(item.id, siteRow);
    }}
  >
    <span class="w-3 pt-0.5 text-xs text-stone-300">{team ? '🔒' : '⋮'}</span>
    <button
      type="button"
      class="min-w-0 flex-1 text-left"
      onclick={() => (selected = { id: item.id, isNew: false })}
    >
      <span
        class="block truncate text-sm font-medium"
        data-testid={tab === 'rules' ? 'rule-row-name' : 'override-row-name'}
      >
        {rowName(item)}
      </span>
      {#if team}
        <span class="rounded bg-amber-100 px-1 text-xs text-amber-800" data-testid="row-team-badge">
          team
        </span>
      {/if}
      <span class="block truncate font-mono text-xs text-stone-500">{rowSummary(item)}</span>
      {#if isSiteScoped(item)}
        <span class="block truncate text-xs text-violet-700" data-testid="row-sites">
          @ {(item.sites ?? []).join(', ')}
        </span>
      {/if}
      {#if by !== undefined}
        <span class="block truncate text-xs text-amber-700" data-testid="override-shadowed">
          shadowed by {by}
        </span>
      {/if}
    </button>
    {#if team}
      <Toggle
        on={!offForMe}
        label="On for me"
        onchange={(on: boolean) => void rulesStore.setTeamItemDisabled(item.id, !on)}
      />
    {:else}
      <Toggle
        on={item.enabled}
        label="Enabled"
        onchange={(on: boolean) => {
          toggle(item.id, on);
        }}
      />
    {/if}
  </li>
{/snippet}

{#snippet tierHeader(number: number, scope: string, count: number)}
  <div
    class="sticky top-0 z-10 flex items-center gap-2 border-y border-stone-200 bg-stone-100 px-3 py-1 text-xs text-stone-500"
    data-testid="tier-header"
  >
    <span class="font-mono">{number}</span><span class="tracking-wide uppercase">{scope}</span>
    <span class="rounded bg-sky-100 px-1 text-sky-800">mine</span>
    {#if rulesStore.team !== null}
      <span>then</span><span class="rounded bg-amber-100 px-1 text-amber-800">team</span>
    {/if}
    <span class="ml-auto">{count}</span>
  </div>
{/snippet}

{#snippet tierEnd(siteDrop: boolean, key: string)}
  <li
    class={['h-6', dropAt === key && 'border-t-2 border-t-sky-500']}
    ondragover={(event) => {
      if (dragging?.site !== siteDrop) return;
      event.preventDefault();
      dropAt = key;
    }}
    ondrop={(event) => {
      event.preventDefault();
      drop(undefined, siteDrop);
    }}
  ></li>
{/snippet}

{#snippet tier(items: readonly Item[], teamItems: readonly Item[], siteDrop: boolean)}
  <ul data-testid={siteDrop ? 'site-tier' : 'global-tier'}>
    {#each items as item (item.id)}
      {@render row(item, siteDrop, 'mine')}
    {:else}
      <li class="px-3 py-2 text-xs text-stone-400">
        {#if !rulesStore.loaded}
          Loading…
        {:else if siteDrop}
          No site {tab === 'rules' ? 'rules' : 'overrides'}{site === undefined
            ? ''
            : ` for ${hostOf(site)}`}.
        {:else}
          No global {tab === 'rules' ? 'rules' : 'overrides'}.
        {/if}
      </li>
    {/each}
    {#if items.length > 0}
      {@render tierEnd(siteDrop, siteDrop ? 'end:site' : 'end:global')}
    {/if}
    {#each teamItems as item (`team:${item.id}`)}
      {@render row(item, siteDrop, 'team')}
    {/each}
  </ul>
{/snippet}

<div class="flex h-screen overflow-hidden bg-white text-stone-900">
  <nav
    class="flex w-60 shrink-0 flex-col gap-4 overflow-y-auto border-r border-stone-200 bg-stone-100 p-3"
  >
    <div class="text-lg font-semibold">Fake Filler</div>
    <div class="flex flex-col gap-0.5">
      <button
        type="button"
        class={[
          navButton,
          view.kind === 'rules' && site === undefined && 'bg-white font-medium shadow-sm',
        ]}
        data-testid="nav-rules"
        onclick={() => {
          showRules(undefined);
        }}
      >
        All rules
      </button>
    </div>
    <div class="flex flex-col gap-0.5" data-testid="nav-sites">
      <div class="px-2 text-xs tracking-wide text-stone-500 uppercase">Sites</div>
      {#each siteOrigins as origin (origin)}
        <button
          type="button"
          class={[
            navButton,
            'font-mono',
            view.kind === 'rules' && site === origin && 'bg-white font-medium shadow-sm',
          ]}
          title={origin}
          data-testid="nav-site"
          onclick={() => {
            showRules(origin);
          }}
        >
          {hostOf(origin)}
        </button>
      {/each}
      <form
        class="mt-1 flex flex-col gap-1"
        onsubmit={(event) => {
          event.preventDefault();
          addOrigin();
        }}
      >
        <input
          class="w-full rounded border border-stone-300 bg-white px-2 py-1 font-mono text-xs"
          placeholder="+ origin…"
          data-testid="add-origin"
          bind:value={originInput}
        />
        {#if originError}<p class="text-xs text-red-700">{originError}</p>{/if}
      </form>
    </div>
    <div class="flex flex-col gap-0.5">
      {#each PAGES as [page, label] (page)}
        <button
          type="button"
          class={[
            navButton,
            view.kind === 'page' && view.page === page && 'bg-white font-medium shadow-sm',
          ]}
          data-testid={`nav-${page}`}
          onclick={() => (view = { kind: 'page', page })}
        >
          {label}
          {#if page === 'team' && rulesStore.team !== null}
            <span
              class="ml-1 rounded bg-amber-100 px-1 text-xs text-amber-800"
              data-testid="team-chip"
            >
              {rulesStore.team.name}
            </span>
          {/if}
        </button>
      {/each}
    </div>
  </nav>

  {#if view.kind === 'page'}
    {@const page = view.page}
    <main class="flex-1 overflow-y-auto p-8">
      <h2 class="mb-4 text-lg font-semibold">{PAGES.find(([p]) => p === page)?.[1]}</h2>
      {#if page === 'settings'}
        <SettingsPage />
      {:else if page === 'team'}
        <TeamPage />
      {:else if page === 'origins'}
        <GrantedOrigins origins={revocable} onrevoke={revoke} error={revokeError} />
      {:else}
        <p class="text-sm text-stone-500">Coming in a later release.</p>
      {/if}
    </main>
  {:else}
    <section class="flex w-md shrink-0 flex-col border-r border-stone-200">
      {#if site !== undefined}
        {@const saved = siteLocaleOf(rulesStore.settings, site)}
        {@const shown = siteLocaleOf(shownSettings, site) ?? defaultLocaleOf(shownSettings)}
        <div class="flex flex-col gap-2 border-b border-stone-200 p-3" data-testid="site-header">
          <div class="truncate font-mono text-sm font-medium" data-testid="site-header-origin">
            {site}
          </div>
          <div class="flex items-center gap-2 text-xs">
            <span class="text-stone-500">Locale</span>
            <div class="flex overflow-hidden rounded border border-stone-300" role="group">
              {#each LOCALES as locale (locale)}
                <button
                  type="button"
                  class={[
                    'px-2 py-0.5 font-medium',
                    shown === locale
                      ? 'bg-stone-900 text-white'
                      : 'bg-white text-stone-600 hover:bg-stone-100',
                  ]}
                  aria-pressed={shown === locale}
                  data-testid={`site-locale-${locale}`}
                  onclick={() => {
                    if (site !== undefined) void rulesStore.setSiteLocale(site, locale);
                  }}
                >
                  {locale.toUpperCase()}
                </button>
              {/each}
            </div>
            <SourceBadge
              source={siteLocaleSource(rulesStore.config, site)}
              testid="site-locale-source"
            />
            {#if saved !== undefined}
              <button
                type="button"
                class="text-sky-700 hover:underline"
                onclick={() => {
                  if (site !== undefined) void rulesStore.setSiteLocale(site, undefined);
                }}
              >
                Reset
              </button>
            {/if}
            {#if access !== undefined}
              <span
                class={['ml-auto', access === 'full' ? 'text-emerald-700' : 'text-stone-500']}
                data-testid="site-access"
              >
                {access === 'full' ? 'full access granted' : 'activeTab only'}
              </span>
            {/if}
          </div>
          <div class="flex items-center gap-2 text-xs">
            <span data-testid="site-rule-count">
              {siteTier.length} site {siteTier.length === 1 ? 'rule' : 'rules'}
            </span>
            <span class="flex-1"></span>
            <button
              type="button"
              class={smallButton}
              data-testid="site-disable-all"
              disabled={siteTier.length === 0}
              onclick={() => {
                setSiteTier(false);
              }}
            >
              Disable all
            </button>
            <button
              type="button"
              class={smallButton}
              data-testid="site-enable-all"
              disabled={siteTier.length === 0}
              onclick={() => {
                setSiteTier(true);
              }}
            >
              Enable all
            </button>
          </div>
        </div>
      {/if}
      <div class="flex items-center gap-1 border-b border-stone-200 p-2">
        {#each [['rules', 'Field rules'], ['overrides', 'Overrides']] as const as [key, label] (key)}
          <button
            type="button"
            class={[
              'rounded px-2 py-1 text-sm',
              tab === key ? 'bg-stone-900 text-white' : 'text-stone-600 hover:bg-stone-100',
            ]}
            data-testid={`tab-${key}`}
            onclick={() => {
              showTab(key);
            }}
          >
            {label}
          </button>
        {/each}
        <span class="flex-1"></span>
        {#if tab === 'rules'}
          <PasteRule parse={parseRule} onpaste={paste} />
        {:else}
          <PasteRule parse={parseOverride} onpaste={pasteOverride} what="override" />
        {/if}
        <button
          type="button"
          class="rounded bg-stone-900 px-2 py-1 text-sm text-white"
          title={tab === 'rules' ? 'New rule' : 'New override'}
          data-testid={tab === 'rules' ? 'new-rule' : 'new-override'}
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
      <div
        class="flex-1 overflow-y-auto"
        data-testid={tab === 'rules' ? 'rule-list' : 'override-list'}
      >
        <section>
          {@render tierHeader(1, 'site', siteTier.length + teamSiteTier.length)}
          {@render tier(siteTier, teamSiteTier, true)}
        </section>
        <section>
          {#if site !== undefined && !globalsOpen}
            <button
              type="button"
              class="w-full border-y border-stone-200 bg-stone-100 px-3 py-1 text-left text-xs text-stone-500"
              data-testid="globals-toggle"
              onclick={() => (globalsOpen = true)}
            >
              ▸ then {globalCount} global {globalCount === 1 ? 'rule' : 'rules'}
            </button>
          {:else}
            {@render tierHeader(2, 'global', globalTier.length + teamGlobalTier.length)}
            {@render tier(globalTier, teamGlobalTier, false)}
          {/if}
        </section>
      </div>
    </section>

    <main class="flex-1 overflow-y-auto bg-stone-50 p-6">
      {#if tab === 'overrides' && selectedTeamOverride !== undefined}
        {#key selectedTeamOverride.id}
          <div class="max-w-xl">
            <OverrideEditor
              override={selectedTeamOverride}
              newId={selectedTeamOverride.id}
              onsave={() => undefined}
              ondelete={() => undefined}
              onduplicate={duplicate}
            />
          </div>
        {/key}
      {:else if tab === 'rules' && selectedTeamRule !== undefined}
        {#key selectedTeamRule.id}
          <div class="max-w-xl">
            <RuleEditor
              rule={selectedTeamRule}
              newId={selectedTeamRule.id}
              onsave={() => undefined}
              ondelete={() => undefined}
              onduplicate={duplicate}
            />
          </div>
        {/key}
      {:else if tab === 'overrides' && selected !== undefined && (selected.isNew || selectedOverride !== undefined)}
        {#key selected.id}
          <div class="max-w-xl">
            <OverrideEditor
              override={selectedOverride}
              newId={selected.id}
              {defaultSites}
              onsave={saveOverride}
              ondelete={removeOverride}
            />
          </div>
        {/key}
      {:else if tab === 'rules' && selected !== undefined && (selected.isNew || selectedRule !== undefined)}
        {#key selected.id}
          <div class="max-w-xl">
            <RuleEditor
              rule={selectedRule}
              newId={selected.id}
              {defaultSites}
              onsave={save}
              ondelete={remove}
            />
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
