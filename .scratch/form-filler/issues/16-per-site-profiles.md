# Per-site profiles

Type: grilling
Status: resolved
Assignee: Si Thu Hpyo
Blocked by: [Custom rule shape](15-custom-rule-shape.md)
Parent: [map](../map.md)

## Question

Is a **per-site profile** a separate concept, or just origin-scoped custom rules? If it is separate, decide:

- **Contents.** Rules, locale, "Safe phone numbers", fixed values?
- **Matching.** Exact origin vs wildcard patterns (`*.staging.example.com`, ports, paths), and how a pattern sits alongside the exact-origin sticky locale from [Locale selection](06-locale-selection.md). Which wins when several match?
- **Choosing a profile.** Is the matching profile applied automatically, or picked from the popup?

## Answer

Resolved 2026-11-28 (grilling).

- **No profile entity.** "Per-site" means site-scoped custom rules (field rules and record overrides with `sites`, from [Custom rule shape](15-custom-rule-shape.md)) plus the exact-origin sticky locale from [Locale selection](06-locale-selection.md). No stored grouping.
- **Contents by site:**
  - **Rules and overrides:** come from `sites`.
  - **Locale:** exact origin only.
  - **Safe phone numbers:** stays a global toggle. A site-scoped `phone` record override (e.g. `090-0000-{digits:4}`) covers the per-site case.
  - **Fixed values:** `value` field rules.
- **Matching:**
  - Rules use host patterns against the top-level tab origin.
  - Locale is a separate exact-origin key, so it never competes with patterns.
  - Precedence is unchanged: site-scoped rules first, then global; within each tier, list order, first match wins.
- **No locale by pattern in v1.** The JA upgrade plus one sticky "Fill JA" click cover preview hosts. A locale rule kind with no matcher can be added later without changing anything else.
- **Choosing:**
  - Always automatic, with no picker and no "fill without rules" action.
  - The popup shows "N site rules active for this site" (field rules + overrides), linking to the options page filtered to that origin.
- **Options site filter:**
  - Input: an origin, prefilled from the popup link or typed in.
  - Shows the site rules whose `sites` match that origin, in evaluation order, with global rules collapsed below.
  - "Disable all / Enable all" flips `enabled` on the shown site rules only, never on global rules.
- **Knock-on effects:**
  - [Team config sharing](18-team-config-sharing.md) has no profile objects to share; it only merges rules and settings.
  - The Options page fog picks up the site filter and the bulk toggle.
