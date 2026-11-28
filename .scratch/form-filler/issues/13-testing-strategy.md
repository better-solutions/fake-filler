# Testing strategy

Type: grilling
Status: resolved
Assignee: Si Thu Hpyo
Blocked by: —
Parent: [map](../map.md)

## Question

How is v1 tested? The tools are fixed by [Tech stack](08-tech-stack.md): Vitest node + browser mode, and Playwright e2e on the unpacked build. Settle:
- **Fixtures.** The set comes from [UI-library adapter coverage](11-ui-library-adapter-coverage.md): React/Vue/Angular native forms, MUI 9 / antd 6 / Vuetify 4 / Element Plus 2, Select2 / Tom Select / Choices.js / react-select, and the 6 date-picker libraries including the flatpickr MAIN-world path. It also includes generic-ARIA and skip cases, Shadow DOM (open/closed/nested), and iframes (same-origin, cross-origin unpermitted, `about:blank`, sandboxed). Decide whether fixtures live in one multi-page Vite app or one app per framework, and how cross-origin frames are served (second port vs hostname).
- **Layer split.** Decide what goes in node unit tests (classifier, `generate`, format step), what goes in Vitest browser mode (fill engine per widget), and what goes in Playwright e2e (trigger → report across frames, permissions, context menu).
- **Determinism.** Use seeded records and snapshot fill reports.
- **Coverage targets and CI.** Decide which runner, whether headed Chrome with the extension loaded, and the gating thresholds.

Starting pattern: the Vite fixture server + Playwright runner from [Fill engine spike](09-fill-engine-spike.md).

From [Permissions and storage](12-permissions-and-storage.md):
- Add an e2e test with **no** `host_permissions` in the manifest. It checks that `activeTab` alone reaches same-origin, `about:blank` and `srcdoc` child frames, which the spike did not verify.
- Add an e2e test of "Fill this field" that right-clicks, then fills the focused element, including a field inside a shadow root.
- Add an e2e test of the per-origin "Grant access" → Re-fill flow, which reuses the same record.

## Answer

Resolved 2026-11-28 (grilling).

- **Fixtures: one multi-page Vite app** (`fixtures/`), the same pattern as the spike.
  - One HTML entry per scenario. The React, Vue and Angular (JIT) plugins are scoped by `include` globs.
  - Served once and shared by Vitest browser mode (which imports the same fixture components) and Playwright e2e.
  - Each fixture renders its framework model into `#state`.
- **Cross-origin frames are split by hostname, not by port.** The top page is `app.localhost` and the child frame is `other.localhost`, on one server (Chrome resolves `*.localhost` to loopback). Match patterns ignore the port, so a port-only split can't model an unpermitted origin.
- **Layer split:**
  - **Node (Vitest):**
    - `generate` (seeded)
    - The format step (canonical value + hints + constraints → string + `adjusted`)
    - Dictionary normalisation and match order
    - Locale resolution
    - valibot schemas and `schemaVersion` migrations
    - Frame-diff logic
  - **Vitest browser mode (Chromium, no extension):**
    - Classifier on DOM snippets (labels, priority, split groups, `decidedBy`)
    - Skip rules
    - Fill engine per widget: every native form and every adapter in [UI-library adapter coverage](11-ui-library-adapter-coverage.md) except flatpickr. The verify/per-char fallback, the date probe and the virtual-list search are covered here.
    - Shadow walker on open roots
  - **Playwright e2e (unpacked build):**
    - Full pipeline across frames → report
    - Closed shadow roots
    - The flatpickr MAIN-world path
    - Frame matrix (same-origin, cross-origin unpermitted, `about:blank`, `srcdoc`, sandboxed)
    - Grant → Re-fill
    - "Fill this field"
    - Popup report, `storage.session`, same-person reuse
  - The walker takes its shadow-root getter as an injected dependency: `el.shadowRoot` in browser mode, `chrome.dom.openOrClosedShadowRoot` in the extension. Browser mode uses no `chrome` mocks.
- **E2E trigger.** Playwright can't click the toolbar or the native context menu.
  - **`wxt build --mode e2e`** declares `host_permissions: ["http://app.localhost/*"]` only, so `other.localhost` stays unpermitted.
  - It exposes the **same handlers** that `commands`, `contextMenus` and the popup call, as an SW test hook stripped from production builds. Playwright drives them with `serviceWorker.evaluate`.
  - "Fill this field": a real `click({button:'right'})` focuses the field (including inside a shadow root), then the context-menu handler runs with a synthetic `{menuItemId, frameId}`.
  - Grant → Re-fill: the test grants in the popup page (opened by URL), then clicks Re-fill and asserts the same record is reused.
  - **activeTab-only reach** (same-origin, `about:blank`, `srcdoc`) depends on [Playwright shortcut grants activeTab?](14-playwright-shortcut-activetab.md):
    - If the shortcut works: a second build with no `host_permissions` and an automated test.
    - If not: a scripted manual check, `pnpm e2e:manual` (headed; waits for a human to press the shortcut, then asserts), run before each release.
- **Determinism:**
  - Every test uses an explicit seed. The e2e hook accepts `{seed}`.
  - A clock is injected into `generate`.
  - `@faker-js/faker` is pinned to an exact version.
  - `generate` has two kinds of tests:
    - Snapshots: a few seeds × JA/EN.
    - A 1,000-seed invariant sweep (plain loop, no fast-check) checking:
      - kana matches kanji
      - zip matches the prefecture/city
      - phone fits the MIC plan or 555-01XX
      - the email is Hepburn of the name
      - the record passes the valibot schema
  - **Fill-report snapshots** are normalised first:
    - `tabId`, `frameId` and timings are dropped.
    - Frames are keyed by fixture path.
    - Fields are sorted by frame, then DOM order.
    - Each field keeps `{fieldType, part, decidedBy, outcome, value}`.
  - Tests also assert the `#state` framework model against the record.
  - Snapshot updates are reviewed by hand. Missing snapshots fail the run (`--ci`).
- **No CI in v1** (user decision). **`pnpm check`** is the gate: typecheck → lint → node → browser → e2e build → e2e. It runs headless with Playwright's pinned Chromium, and no git hooks are forced.
  - Coverage thresholds are set in Vitest config (v8, lines and branches): 90% for `src/generate` + format step + `src/shared`, and 75% for `src/engine`. There is no e2e coverage.
  - A **coverage matrix test** fails if any adapter or library in the registry lacks a fixture and a fill test.
  - **`pnpm test:latest`** is a manual drift check: upgrade the fixture libraries in a temp copy and run browser + e2e.
