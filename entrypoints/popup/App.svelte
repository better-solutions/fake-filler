<script lang="ts">
  import { browser } from 'wxt/browser';
  import { requestReveal } from '../../src/background/reveal';
  import { isRestrictedUrl } from '../../src/shared/actions';
  import { describePart } from '../../src/shared/field-type';
  import { grantPatterns, TOP_FRAME_ID } from '../../src/shared/frames';
  import { describeLocale, type Locale } from '../../src/shared/locale';
  import { parseRefillResult, type RefillRequest } from '../../src/shared/messages';
  import { tabIdFromSearch } from '../../src/shared/popup-tab';
  import {
    describeAge,
    describeOutcome,
    type FieldOutcome,
    type FillReport,
  } from '../../src/shared/report';
  import { parseTabSession, tabSessionKey } from '../../src/shared/session';
  import { hostOf, siteItemsFor } from '../../src/shared/sites';
  import { describeShadowed } from '../../src/shared/overrides';
  import { effectiveOverrides, effectiveRules, effectiveSettings } from '../../src/shared/team';
  import {
    CONFIG_KEY,
    defaultLocaleOf,
    loadConfig,
    originOf,
    readConfig,
    siteLocaleOf,
    updateConfig,
    warnSettings,
    withSiteLocale,
    type StoredConfig,
  } from '../../src/shared/settings';

  const LOCALES: readonly Locale[] = ['en', 'ja'];

  const OUTCOME_CLASS: Record<FieldOutcome, string> = {
    filled: 'text-emerald-700',
    adjusted: 'text-sky-700',
    invalid: 'text-orange-700',
    generic: 'text-amber-700',
    skipped: 'text-slate-500',
    failed: 'text-red-700',
  };

  type View =
    | { kind: 'loading' }
    | { kind: 'empty' }
    | { kind: 'report'; report: FillReport }
    | { kind: 'error'; message: string };

  let view = $state<View>({ kind: 'loading' });
  /** The tab shows a page Chrome never lets an extension fill. */
  let restricted = $state(false);
  let tabId = $state<number | undefined>();
  /** Ticks so "N min ago" stays current while the popup is open. */
  let now = $state(Date.now());
  /** One-line feedback for the row click and the copy button. */
  let notice = $state<{ text: string; error: boolean } | undefined>();

  $effect(() => {
    const timer = setInterval(() => {
      now = Date.now();
    }, 15_000);
    return () => {
      clearInterval(timer);
    };
  });

  function reveal(key: string, frameId: number | undefined): void {
    if (tabId === undefined) return;
    notice = undefined;
    requestReveal(tabId, key, frameId)
      .then((found) => {
        if (!found) notice = { text: 'That field is no longer on the page.', error: true };
      })
      .catch((error: unknown) => {
        notice = { text: `Could not reach the page: ${String(error)}`, error: true };
      });
  }

  /**
   * Frames the last fill could not reach: `grant` until the user grants their
   * origins, then `refill` to fill them with the same person.
   */
  let access = $state<'grant' | 'refill' | 'refilling'>('grant');

  // A report with unreachable frames whose origins are already granted only needs a re-fill.
  $effect(() => {
    const origins = view.kind === 'report' ? view.report.unreachable : undefined;
    if (origins === undefined || origins.length === 0) return;
    let live = true;
    browser.permissions
      .contains({ origins: grantPatterns(origins) })
      .then((granted) => {
        if (live) access = granted ? 'refill' : 'grant';
      })
      .catch(() => {
        // Unknown: offer the grant, which settles it.
      });
    return () => {
      live = false;
    };
  });

  /** Request from the click itself: `permissions.request` needs the user gesture. */
  function grantAccess(origins: readonly string[]): void {
    notice = undefined;
    browser.permissions
      .request({ origins: grantPatterns(origins) })
      .then((granted) => {
        if (granted) access = 'refill';
        else notice = { text: 'Access was not granted.', error: true };
      })
      .catch((error: unknown) => {
        notice = { text: `Could not ask for access: ${String(error)}`, error: true };
      });
  }

  /** Fill the page again with the tab's person; the new report arrives through storage. */
  function refill(): void {
    if (tabId === undefined) return;
    notice = undefined;
    access = 'refilling';
    const request: RefillRequest = { type: 'refill', tabId };
    browser.runtime
      .sendMessage(request)
      .then((reply: unknown) => {
        const result = parseRefillResult(reply);
        if (result?.ok === true) {
          // The new report re-checks whether its unreachable origins are granted.
          access = 'grant';
          return;
        }
        notice = { text: `Re-fill failed: ${result?.error ?? 'no reply'}`, error: true };
      })
      .catch((error: unknown) => {
        notice = { text: `Re-fill failed: ${String(error)}`, error: true };
      })
      .finally(() => {
        // A new report re-checks the grant; without one, offer Re-fill again.
        if (access === 'refilling') access = 'refill';
      });
  }

  /** Copy from the click itself: the clipboard needs the user gesture. */
  function copyReport(report: FillReport): void {
    notice = undefined;
    navigator.clipboard
      .writeText(JSON.stringify(report, null, 2))
      .then(() => {
        notice = { text: 'Report copied as JSON.', error: false };
      })
      .catch((error: unknown) => {
        notice = { text: `Could not copy: ${String(error)}`, error: true };
      });
  }

  /** The tab's top-level origin and its locale settings; unset on pages without an origin. */
  interface SiteLocale {
    origin: string;
    /** What the user saved for this origin; unset means it inherits the team seed or default. */
    saved: Locale | undefined;
    /** The team config's locale for this origin, if it seeds one. */
    team: Locale | undefined;
    defaultLocale: Locale;
    /** Enabled field rules and overrides scoped to a pattern covering this origin. */
    siteItems: number;
  }

  let site = $state<SiteLocale | undefined>();
  let siteError = $state<string | undefined>();

  function showSite(origin: string, config: StoredConfig): void {
    const enabled = [...effectiveRules(config, origin), ...effectiveOverrides(config, origin)];
    site = {
      origin,
      saved: siteLocaleOf(config.personal.settings, origin),
      team: siteLocaleOf(config.team?.settings ?? {}, origin),
      defaultLocale: defaultLocaleOf(effectiveSettings(config)),
      siteItems: siteItemsFor(enabled, origin).length,
    };
  }

  /** Save (or with `undefined`, reset) this origin's locale; it applies from the next fill. */
  function saveSiteLocale(locale: Locale | undefined): void {
    if (site === undefined) return;
    const { origin } = site;
    siteError = undefined;
    updateConfig(
      browser.storage.local,
      (config) => withSiteLocale(config, origin, locale),
      warnSettings,
    )
      .then((config) => {
        showSite(origin, config);
      })
      .catch((error: unknown) => {
        siteError = `Could not save: ${String(error)}`;
      });
  }

  /** The options page with this origin selected in its Sites view. */
  function openSiteRules(origin: string): void {
    const url = browser.runtime.getURL(`/options.html?origin=${encodeURIComponent(origin)}`);
    browser.tabs.create({ url }).catch((error: unknown) => {
      siteError = `Could not open the options page: ${String(error)}`;
    });
  }

  async function resolveTabId(): Promise<number | undefined> {
    const explicit = tabIdFromSearch(location.search);
    if (explicit !== undefined) return explicit;
    const [active] = await browser.tabs.query({ active: true, currentWindow: true });
    return active?.id;
  }

  function showSession(stored: unknown): void {
    const session = parseTabSession(stored);
    view = session ? { kind: 'report', report: session.report } : { kind: 'empty' };
  }

  $effect(() => {
    let key: string | undefined;
    // Subscribe before any await so cleanup always removes this listener.
    const onChanged = (changes: Record<string, { newValue?: unknown }>): void => {
      const change = key === undefined ? undefined : changes[key];
      if (change) showSession(change.newValue);
    };
    browser.storage.session.onChanged.addListener(onChanged);
    // A "Fill page as" fill may save this origin's locale while the popup is open.
    const onLocalChanged = (changes: Record<string, { newValue?: unknown }>): void => {
      const change = changes[CONFIG_KEY];
      if (change && site) showSite(site.origin, readConfig(change.newValue, warnSettings));
    };
    browser.storage.local.onChanged.addListener(onLocalChanged);

    resolveTabId()
      .then(async (id) => {
        tabId = id;
        if (id === undefined) {
          view = { kind: 'empty' };
          return;
        }
        key = tabSessionKey(id);
        const [stored, url, config] = await Promise.all([
          browser.storage.session.get(key),
          // A closed tab still shows its last report, just without the locale control.
          browser.tabs.get(id).then(
            (tab) => tab.url,
            () => undefined,
          ),
          loadConfig(browser.storage.local, warnSettings),
        ]);
        // A closed tab has no URL; only an open one can be restricted.
        restricted = url !== undefined && isRestrictedUrl(url);
        const origin = originOf(url);
        if (origin !== undefined && !restricted) showSite(origin, config);
        showSession(stored[key]);
      })
      .catch((error: unknown) => {
        view = { kind: 'error', message: String(error) };
      });

    return () => {
      browser.storage.session.onChanged.removeListener(onChanged);
      browser.storage.local.onChanged.removeListener(onLocalChanged);
    };
  });

  function pagePath(url: string): string {
    try {
      return new URL(url).pathname;
    } catch {
      return url;
    }
  }
</script>

<main class="w-80 bg-white p-4 text-sm text-slate-900">
  <h1 class="mb-2 text-base font-semibold">Fake Filler</h1>

  {#if restricted}
    <p class="mb-3 rounded bg-slate-100 p-2 text-xs text-slate-600" data-testid="restricted">
      This page can’t be filled: Chrome doesn’t let extensions change browser pages, the Web Store
      or the PDF viewer.
    </p>
  {/if}

  {#if site}
    <div class="mb-3 flex items-center gap-2 text-xs" data-testid="site-locale">
      <span class="min-w-0 truncate text-slate-600" title={site.origin} data-testid="site-origin">
        {hostOf(site.origin)}
      </span>
      <span class="text-slate-400" aria-hidden="true">·</span>
      <div
        class="flex shrink-0 overflow-hidden rounded border border-slate-300"
        role="group"
        aria-label="Locale for this site"
      >
        {#each LOCALES as locale (locale)}
          <button
            type="button"
            class={[
              'px-2 py-0.5 font-medium',
              site.saved === locale
                ? 'bg-slate-900 text-white'
                : 'bg-white text-slate-600 hover:bg-slate-100',
            ]}
            aria-pressed={site.saved === locale}
            onclick={() => {
              saveSiteLocale(locale);
            }}
          >
            {locale.toUpperCase()}
          </button>
        {/each}
      </div>
      {#if site.saved === undefined}
        <span class="shrink-0 text-slate-400" data-testid="site-locale-default">
          {site.team === undefined
            ? `${site.defaultLocale.toUpperCase()} (default)`
            : `${site.team.toUpperCase()} (team)`}
        </span>
      {:else}
        <button
          type="button"
          class="shrink-0 text-sky-700 hover:underline"
          data-testid="site-locale-reset"
          onclick={() => {
            saveSiteLocale(undefined);
          }}
        >
          Reset
        </button>
      {/if}
    </div>
    <button
      type="button"
      class="mb-3 block text-xs text-sky-700 hover:underline"
      data-testid="site-rules-link"
      onclick={() => {
        if (site) openSiteRules(site.origin);
      }}
    >
      {site.siteItems}
      {site.siteItems === 1 ? 'site rule' : 'site rules'} active for this site
    </button>
    {#if siteError}
      <p class="mb-2 text-xs text-red-700">{siteError}</p>
    {/if}
  {/if}

  {#if view.kind === 'loading'}
    <p class="text-slate-500">Loading…</p>
  {:else if view.kind === 'empty'}
    <p class="text-slate-500" data-testid="empty-report">
      No fill yet. Press the “Fill page” shortcut.
    </p>
  {:else if view.kind === 'error'}
    <p class="text-red-700">{view.message}</p>
  {:else}
    <section data-testid="fill-report">
      <div class="flex items-baseline justify-between gap-2">
        <h2 class="min-w-0 truncate text-xs text-slate-500">
          Last fill · <span data-testid="report-page">{pagePath(view.report.pageUrl)}</span>
          · <span data-testid="report-age">{describeAge(view.report.filledAt, now)}</span>
        </h2>
        <button
          type="button"
          class="shrink-0 rounded border border-slate-300 px-2 py-0.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          data-testid="copy-report"
          onclick={() => {
            if (view.kind === 'report') copyReport(view.report);
          }}
        >
          Copy as JSON
        </button>
      </div>
      <p class="text-xs text-slate-500">
        Seed <span class="font-mono" data-testid="report-seed">{view.report.seed}</span>
      </p>
      <p class="mb-2 text-xs text-slate-500">
        Locale <span data-testid="report-locale">{describeLocale(view.report.locale)}</span>
        {#if view.report.scope !== undefined && view.report.scope !== 'page'}
          · Scope <span data-testid="report-scope">{view.report.scope}</span>
        {/if}
      </p>
      {#if view.report.note}
        <p class="mb-2 text-xs text-amber-700" data-testid="report-note">{view.report.note}</p>
      {/if}
      {#if view.report.unreachable !== undefined && view.report.unreachable.length > 0}
        {@const origins = view.report.unreachable}
        <div class="mb-2 rounded bg-amber-50 p-2 text-xs text-amber-900" data-testid="unreachable">
          <p class="mb-1">
            {origins.length === 1 ? 'A frame' : 'Frames'} from these sites couldn’t be filled:
          </p>
          <ul class="mb-2 font-mono">
            {#each origins as origin (origin)}
              <li class="truncate" data-testid="unreachable-origin">{origin}</li>
            {/each}
          </ul>
          {#if access === 'grant'}
            <button
              type="button"
              class="rounded bg-amber-700 px-2 py-0.5 font-medium text-white hover:bg-amber-800"
              data-testid="grant-access"
              onclick={() => {
                grantAccess(origins);
              }}
            >
              Grant access
            </button>
          {:else}
            <button
              type="button"
              class="rounded bg-slate-900 px-2 py-0.5 font-medium text-white hover:bg-slate-700 disabled:opacity-50"
              data-testid="refill"
              disabled={access === 'refilling'}
              onclick={refill}
            >
              {access === 'refilling' ? 'Re-filling…' : 'Re-fill (same person)'}
            </button>
          {/if}
        </div>
      {/if}
      {#if view.report.overrides !== undefined && view.report.overrides.length > 0}
        <div class="mb-2 text-xs" data-testid="report-record">
          <p class="font-medium text-slate-700">Record</p>
          <ul class="font-mono text-slate-600">
            {#each view.report.overrides as applied (applied.id)}
              <li data-testid="report-override">
                {applied.key} ← {applied.layer === undefined ? '' : `${applied.layer} `}override “{applied.name}”
              </li>
            {/each}
          </ul>
        </div>
      {/if}
      {#if (view.report.shadowedOverrides ?? []).length > 0 || (view.report.invalidOverrides ?? []).length > 0 || (view.report.unmatchedSiteRules ?? []).length > 0}
        <div class="mb-2 text-xs" data-testid="report-rules">
          <p class="font-medium text-slate-700">Rules</p>
          <ul class="text-amber-800">
            {#each view.report.unmatchedSiteRules ?? [] as unmatched (unmatched.id)}
              <li data-testid="report-unmatched-rule">
                {unmatched.layer === undefined ? '' : `${unmatched.layer} `}site rule “{unmatched.name}”
                matched no field
              </li>
            {/each}
            {#each view.report.invalidOverrides ?? [] as bad (bad.id)}
              <li data-testid="report-invalid-override">
                {bad.key} override “{bad.name}” not applied: “{bad.value}” is not a valid {bad.key}
              </li>
            {/each}
            {#each view.report.shadowedOverrides ?? [] as shadowed (shadowed.id)}
              <li data-testid="report-shadowed">{describeShadowed(shadowed)}</li>
            {/each}
          </ul>
        </div>
      {/if}
      {#if view.report.ruleErrors !== undefined && view.report.ruleErrors.length > 0}
        <ul class="mb-2 rounded bg-red-50 p-2 text-xs text-red-800" data-testid="rule-errors">
          {#each view.report.ruleErrors as error (error)}
            <li>{error}</li>
          {/each}
        </ul>
      {/if}
      {#if notice}
        <p
          class={['mb-2 text-xs', notice.error ? 'text-red-700' : 'text-emerald-700']}
          data-testid="report-notice"
        >
          {notice.text}
        </p>
      {/if}
      {#if view.report.fields.length === 0}
        <p class="text-slate-500">No fields found.</p>
      {:else}
        <ul class="divide-y divide-slate-200">
          {#each view.report.fields as field (`${String(field.frameId ?? TOP_FRAME_ID)}:${field.key}`)}
            <li data-testid="report-field">
              <button
                type="button"
                class="flex w-full items-center justify-between gap-2 py-1 text-left hover:bg-slate-50"
                title="Show on page"
                onclick={() => {
                  reveal(field.key, field.frameId);
                }}
              >
                <span class="min-w-0">
                  <span class="block truncate" data-field-key={field.key} title={field.reason}>
                    {field.label || field.key}
                  </span>
                  <span class="block truncate text-xs text-slate-500">
                    <span data-testid="field-type">
                      {field.fieldType}{field.part === undefined
                        ? ''
                        : `.${describePart(field.part)}`}
                    </span>
                    ·
                    <span data-testid="field-decided-by">
                      {field.rule === undefined ? field.decidedBy : `rule: ${field.rule.name}`}
                    </span>
                    {#if field.rule?.layer !== undefined}
                      <span
                        class={[
                          'rounded px-1',
                          field.rule.layer === 'team'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-sky-100 text-sky-800',
                        ]}
                        data-testid="field-rule-layer"
                      >
                        {field.rule.layer}
                      </span>
                    {/if}
                  </span>
                  <span
                    class="block truncate font-mono text-xs text-slate-700"
                    data-testid="field-value"
                  >
                    {field.value}
                  </span>
                </span>
                <span
                  class={[OUTCOME_CLASS[field.outcome], 'max-w-40 shrink-0 text-right break-words']}
                  data-testid="field-outcome"
                  title={field.reason}
                >
                  {describeOutcome(field)}
                </span>
              </button>
            </li>
          {/each}
        </ul>
      {/if}
    </section>
  {/if}
</main>
