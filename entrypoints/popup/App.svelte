<script lang="ts">
  import { browser } from 'wxt/browser';
  import { describePart } from '../../src/shared/field-type';
  import { describeLocale } from '../../src/shared/locale';
  import { tabIdFromSearch } from '../../src/shared/popup-tab';
  import type { FieldOutcome, FillReport } from '../../src/shared/report';

  const OUTCOME_CLASS: Record<FieldOutcome, string> = {
    filled: 'text-emerald-700',
    adjusted: 'text-sky-700',
    invalid: 'text-orange-700',
    generic: 'text-amber-700',
    skipped: 'text-slate-500',
    failed: 'text-red-700',
  };
  import { parseTabSession, tabSessionKey } from '../../src/shared/session';

  type View =
    | { kind: 'loading' }
    | { kind: 'empty' }
    | { kind: 'report'; report: FillReport }
    | { kind: 'error'; message: string };

  let view = $state<View>({ kind: 'loading' });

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

    resolveTabId()
      .then(async (tabId) => {
        if (tabId === undefined) {
          view = { kind: 'empty' };
          return;
        }
        key = tabSessionKey(tabId);
        const stored = await browser.storage.session.get(key);
        showSession(stored[key]);
      })
      .catch((error: unknown) => {
        view = { kind: 'error', message: String(error) };
      });

    return () => {
      browser.storage.session.onChanged.removeListener(onChanged);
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
  <h1 class="mb-3 text-base font-semibold">Fake Filler</h1>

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
      <h2 class="text-xs text-slate-500">
        Last fill · <span data-testid="report-page">{pagePath(view.report.pageUrl)}</span>
      </h2>
      <p class="text-xs text-slate-500">
        Seed <span class="font-mono" data-testid="report-seed">{view.report.seed}</span>
      </p>
      <p class="mb-2 text-xs text-slate-500">
        Locale <span data-testid="report-locale">{describeLocale(view.report.locale)}</span>
      </p>
      {#if view.report.fields.length === 0}
        <p class="text-slate-500">No fields found.</p>
      {:else}
        <ul class="divide-y divide-slate-200">
          {#each view.report.fields as field (field.key)}
            <li class="flex items-center justify-between gap-2 py-1" data-testid="report-field">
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
                  · <span data-testid="field-decided-by">{field.decidedBy}</span>
                </span>
              </span>
              <span
                class={OUTCOME_CLASS[field.outcome]}
                data-testid="field-outcome"
                title={field.reason}
              >
                {field.outcome}
              </span>
            </li>
          {/each}
        </ul>
      {/if}
    </section>
  {/if}
</main>
