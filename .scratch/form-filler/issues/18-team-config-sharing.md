# Team config sharing

Type: grilling
Status: resolved
Assignee: Si Thu Hpyo
Blocked by: [Custom rule shape](15-custom-rule-shape.md), [Per-site profiles](16-per-site-profiles.md), [storage.managed for team config](17-storage-managed-for-team-config.md)
Parent: [map](../map.md)

## Question

How does the team share one config of rules (incl. site-scoped rules — there are no profile objects, see [Per-site profiles](16-per-site-profiles.md)) and locale defaults? Decide:

- **Channel.** Export/import JSON, `storage.managed`, a fetched URL, or a combination.
- **File format.** Versioned and validated with valibot, matching the storage format in [Permissions and storage](12-permissions-and-storage.md).
- **Merging.** How a team config merges with personal settings: replace, layer, or per-item override. On conflict, which wins, and how is that shown?
- **Scope.** What is excluded from sharing (granted origins, sticky per-origin locale?).
- **Staleness.** How a stale import is noticed.

## Answer

Resolved 2026-11-28 (grilling).

- **Channel:** a JSON file, exported and imported on the options page via a file picker or a "Paste JSON" box.
  - The canonical file is committed to a team repo, e.g. `qa/form-filler.config.json`, so it gets review and history.
  - Not in v1: URL fetch (it needs a host permission and runs into private-repo auth; deferred to the Distribution fog) and `storage.managed` (see [storage.managed for team config](17-storage-managed-for-team-config.md)).
- **Merge: two layers.**
  - The **team layer** is read-only. Only one exists at a time. Re-importing replaces it whole and never touches personal items.
  - The **personal layer** holds the user's own rules, overrides and settings.
  - To change a team rule locally, the user either disables it per id (`disabledTeamRuleIds`, personal state) or uses "Duplicate to personal" and edits the copy, which gets a new id.
  - This maps onto the future managed order `defaults < managed < local`: managed data would plug in where the team layer sits.
- **Precedence:** specificity first, then ownership.
  - Field rules: personal site → team site → personal global → team global. First match wins; disabled team rules are skipped.
  - Record overrides: the same four steps per key.
  - Report: a `team`/`mine` badge next to `decidedBy: rule`. Shadowed overrides name their layer, e.g. `email: team "QA catch-all" shadowed by mine "My inbox"`.
  - Options page: one list in evaluation order. Team rules are badged, not draggable and not editable. The user reorders only their own rules, within their tier.
- **Scope, meaning what the team file carries:**
  - Field rules and record overrides: layered as above.
  - `defaultLocale` and `safePhones`: team defaults. A personal value wins when it is set.
  - `siteLocales` (exact origin → locale): team seeds. The user's sticky popup choice wins. Popup "reset" clears only the personal entry, so the origin falls back to the team seed, then the global default.
  - Personal settings are optional: unset means inherit from team, then the built-in default. The UI labels where each value came from: `mine` / `team` / `default`.
  - Never shared: granted origins (Chrome permissions, per machine), disabled-team-rule toggles, session data.
- **File format:**
  ```jsonc
  { "$schema"?: "...", "format": "form-filler-config", "schemaVersion": N, "name": "Acme QA",
    "source"?: "https://…/form-filler.config.json", "exportedAt": "ISO",
    "rules": [], "overrides": [], "settings": { "defaultLocale"?, "safePhones"?, "siteLocales"? } }
  ```
  - Uses the same valibot schemas as storage. `schemaVersion` is the same counter as storage. The extension ignores `$schema`.
  - Older files run through the storage migration chain. Newer files are rejected: "This config needs a newer Form Filler".
  - Validation is **all-or-nothing**. Parsing plus every save-time rule check runs, and any error rejects the whole file with path-level errors (`rules[4].matcher.label: invalid regex`). Duplicate ids are an error.
  - Rule ids are kept across re-imports, so disabled toggles carry over. Toggles whose id has disappeared are pruned silently.
  - Import shows a **diff preview** against the current team layer (`+3 rules, −1, ~2 changed, settings: defaultLocale en→ja`), then asks the user to confirm.
- **Authoring:**
  - The maintainer builds and tests rules in their personal layer.
  - **Export** has checkboxes for team layer, mine and settings. The output is one file, flattened in evaluation order (personal before team within each tier). The name defaults to the current team name.
  - When the maintainer re-imports, the preview offers "N of your rules are now in the team config — remove from mine?", checked by default (matched by id).
  - Hand-editing is first-class: the build emits `form-filler.config.schema.json` from the valibot schemas (`@valibot/to-json-schema`), so `$schema` gives editor autocomplete.
  - Single rules are shared with "Copy rule as JSON" / "Paste rule". A pasted rule goes into personal and gets a new id if its id collides.
  - Exporting with only "mine" checked is the backup and machine-move path.
- **Staleness:**
  - The team layer stores `{name, source?, exportedAt, importedAt, hash}`. The hash is a short hash of the normalised file content.
  - The options header shows `Team: Acme QA · exported 2026-11-20 · a3f9c1`, plus "Open source ↗" when `source` is set. That just opens a tab, with no fetch and no permission.
  - A muted "may be outdated" hint appears when `exportedAt` is more than 30 days old.
  - The copied JSON report includes `teamConfig: {name, exportedAt, hash} | null`, so version mismatches show up when people compare fills.
  - No popup nagging, no badge and no `minExtensionVersion`.
- **Lifecycle and storage:**
  - "Remove team config" clears the team layer and prunes the disabled toggles. Personal items are untouched.
  - `storage.local` holds `{ schemaVersion, personal: { rules, overrides, settings }, team: {…} | null, disabledTeamRuleIds }`. This replaces the flat settings object from [Permissions and storage](12-permissions-and-storage.md).
