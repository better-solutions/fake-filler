# Options page

Type: prototype
Status: resolved
Assignee: Si Thu Hpyo
Blocked by: —
Parent: [map](../map.md)

## Question

What does the v1 options page contain, and how is it laid out? Every input is now decided, so this is about structure and interaction, not new behaviour. It must hold:

- **Rules.** From [Custom rule shape](15-custom-rule-shape.md): an ordered rule list with drag reorder within each tier, an enabled toggle, a rule editor with save-time validation and a rendered sample, and copy/paste of a single rule as JSON.
- **Site filter.** From [Per-site profiles](16-per-site-profiles.md): an origin input, prefilled from the popup link; the matching site rules in evaluation order, with global rules collapsed below; bulk enable/disable for site rules only.
- **Team config.** From [Team config sharing](18-team-config-sharing.md):
  - Import from a file or a paste, with a diff preview and promotion cleanup.
  - Export with checkboxes (team layer, mine, settings).
  - A header showing name · exported · hash, an "Open source ↗" link and the 30-day hint.
  - A "Remove team config" button.
  - `team`/`mine` badges, with team rules locked; per-id disable and "Duplicate to personal".
- **Settings.** Global default locale, the saved-origin locale list (with team seeds), and the "Safe phone numbers" toggle. Each shows where its value comes from: `mine` / `team` / `default`.
- **Granted origins.** A list with a revoke button per origin ([Permissions and storage](12-permissions-and-storage.md)).
- **Open.** Should there be a "re-fill from a pasted record seed" tool?

Decide the page structure (tabs vs one long page vs sidebar), how the rule editor works (inline vs drawer/modal), and how the site filter and the team badges sit within the one evaluation-order list. Prototype in Svelte 5 + Tailwind (throwaway).

## Answer

Resolved 2026-11-28 (prototype). The user chose **variant C, site-first 3-pane**, out of three. The prototype is on the throwaway branch `prototype/options-page` (commit `98300c0`), under `prototypes/options-page/`, variant `?variant=C`. The rejected options were A (tabs with a drawer editor) and B (one long page with an inline editor and fields and overrides mixed in one list).

- **Structure: three panes.**
  - **Left rail:**
    - A team chip at the top: `Team: <name> · <hash>`, linking to Team config.
    - **All rules**.
    - **Sites**: a list of origins, plus a "+ origin…" input. The origins come from:
      - granted origins
      - per-site locale entries, both mine and team seeds
      - the popup link
      - origins typed in this session
    - Pages: **Team config**, **Settings**, **Granted origins**, **Tools**.
  - **Middle:** the rule list.
  - **Right:** a docked rule editor, with "Select a rule" when nothing is selected.
  - A page from the rail replaces both the middle and right panes.
- **The site filter is choosing a site.**
  - The popup link `?origin=` opens that origin selected.
  - A site header shows:
    - the origin
    - its locale selector, with a `mine`/`team`/`default` badge
    - access status: "full access granted" or "activeTab only"
    - "N site rules" with **Disable all / Enable all**, which acts on the shown site rules only
  - The list shows the tiers "mine · site" and "team · site" filtered to that origin. The global tiers collapse into "▸ then N global rules".
- **The list:**
  - **Field rules | Overrides** tabs. They are separate lists because overrides are evaluated per key.
  - Sticky tier headers, numbered 1–4 in evaluation order, each with scope and a `mine`/`team` badge.
  - Compact rows: name, matcher → action, `@ sites`, and an enabled toggle.
  - Team rows show 🔒 and can't be dragged. Their toggle writes `disabledTeamRuleIds`.
  - Personal rows can be dragged, but only within their own tier.
  - "Paste rule" and "+" sit in the list toolbar.
- **The editor (right pane):**
  - Name, sites (one host pattern per line), and matcher fields: selector, label, name/id.
  - The action is Force type, Value template or Skip.
    - Force type has `part` and the format options that apply to the field type.
    - Overrides have key + template.
  - A rendered sample for JA and EN, and the placeholder list.
  - Validation runs on Save and shows path-level errors.
  - Copy as JSON and Delete.
  - A team rule opens read-only, with **Duplicate to personal**, which opens the copy, and **Copy as JSON**.
- **Pages:**
  - **Team config:** header (name · exported · hash, "Open source ↗", the 30-day "may be outdated" hint, "Remove team config").
    - Import: file picker or paste, then a diff preview with +/−/~ and settings changes, with the promotion-cleanup checkbox checked by default.
    - Export: checkboxes (team / mine / settings) and a name field.
  - **Settings:** default locale, Safe phone numbers, and the per-site locale table. Each shows its source badge. Reset falls back to team, then default.
  - **Granted origins:** a list with Revoke.
- **Re-fill from seed: kept.** It goes under **Tools**: seed + EN|JA + target tab → Fill.
  - It rebuilds the record from the seed and applies the user's *current* rules.
  - The options page has no activeTab grant, so it can only target tabs whose origin is granted. Other tabs show as disabled, with a pointer to grant access from the fill report.
