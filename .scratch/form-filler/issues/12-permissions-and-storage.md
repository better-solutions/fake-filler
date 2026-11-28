# Permissions and storage

Type: grilling
Status: resolved
Assignee: Si Thu Hpyo
Blocked by: —
Parent: [map](../map.md)

## Question

What does the v1 manifest request, and what does the extension store? Settle:
- **Required permissions:** `activeTab`, `scripting`, `contextMenus`, `storage`, others?
- **Cross-origin frame access:** `optional_host_permissions: ["<all_urls>"]` is granted at runtime from the report's "Grant access" button. Is the grant per origin, or all-URLs at once?
- **Injection model:** programmatic `executeScript` on trigger only, or also declared `content_scripts`, e.g. for the context-menu "Fill this field" target? Note that `activeTab` is granted by the shortcut, the context menu and the popup.
- **Storage:**
  - Settings in `storage.sync` vs `storage.local`, given sync quotas and the team-shared config still to come.
  - Last person record in `storage.session`, per tab.
  - Whether the fill report or values persist anywhere.
  - No telemetry.

Inputs: [Shadow DOM and iframes in MV3](03-shadow-dom-and-iframes-in-mv3.md), [Trigger UX and fill scope](07-trigger-ux-and-fill-scope.md), [Locale selection](06-locale-selection.md).

From [Fill engine spike](09-fill-engine-spike.md):
- The frame diff needs the `webNavigation` permission (`getAllFrames`).
- Verify manually that an `activeTab`-only grant reaches same-origin child frames and `about:blank` frames. The spike used `host_permissions`.

From [UI-library adapter coverage](11-ui-library-adapter-coverage.md): the flatpickr adapter needs `executeScript({world:'MAIN'})` on the target frame. `scripting` covers this, and the MAIN call needs the same host access as the frame.

## Answer

Resolved 2026-11-28 (grilling).

- **Injection: on trigger only.** No declared `content_scripts`.
  - Every fill runs `executeScript({allFrames})` under `activeTab`.
  - "Fill this field" injects only into the context-menu `info.frameId`. In Chrome a right-click focuses the field under the cursor, so the target is the deepest focused element, followed through shadow roots via `shadowRoot.activeElement`.
  - If nothing focusable has focus, the report says "no field under cursor".
  - Nothing runs on a page until the user triggers a fill.
- **Required permissions:** `activeTab`, `scripting`, `contextMenus`, `storage`, `webNavigation`.
  - `webNavigation` (for the `getAllFrames` diff) triggers the install warning "Read your browsing history". That is acceptable for an internal tool.
  - Not needed:
    - `tabs`: `tab.url` comes from `activeTab`, and `tabs.onRemoved` needs no permission.
    - `clipboardWrite`: `navigator.clipboard` works on a popup click.
    - `commands`: it is a manifest key, not a permission.
    - Badge reset: per-tab badge text resets on navigation by itself.
- **Optional host permissions:** `optional_host_permissions: ["<all_urls>"]`, granted **per origin**.
  - The report's "Grant access" button requests `scheme://host/*` for every unreachable origin in one `permissions.request` prompt, from within the popup's click handler.
  - Match patterns ignore the port, so `http://localhost/*` covers dev setups that use several ports.
  - After a grant, the popup offers **Re-fill**, which reuses the tab's person record.
  - Grants persist. The options page lists granted origins, each with a revoke button.
  - The flatpickr MAIN-world call uses the same frame access.
- **Settings in `storage.local` only.**
  - One versioned object `{ schemaVersion, defaultLocale, siteLocales, safePhones, … }`, parsed with valibot on read.
  - If parsing fails, it falls back to defaults and logs. Migrations are keyed by `schemaVersion`.
  - No `storage.sync`: its 8 KB per item limit is too small for the growing origin map and custom rules, and it is personal sync, not team sharing.
- **Session data in `storage.session`** under `tab:<tabId>`: `{ record (with seed + locale), report (with page URL) }`.
  - Kept across navigation until the next fill or until the tab closes (`tabs.onRemoved`). Lost on browser restart.
  - Access level stays at the default `TRUSTED_CONTEXTS`. Content scripts receive the record by message.
  - The popup labels the report with its page, for example "Last fill · /signup · 2 min ago".
- **Not stored:** no fill history, nothing kept across restarts, no telemetry. "Copy as JSON" is the only way data leaves the extension.
- **Follow-ups:**
  - Testing strategy: an e2e test that runs without `host_permissions`, to check that `activeTab` alone reaches same-origin and `about:blank` child frames. Also an e2e test of "Fill this field" via right-click focus.
  - Options page: the granted-origins list with revoke.
  - Custom rules & team sharing: `storage.managed` is a candidate channel.
  - Distribution: an enterprise force-install hides the install warning.
