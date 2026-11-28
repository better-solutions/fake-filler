# Custom rule shape

Type: grilling
Status: resolved
Assignee: Si Thu Hpyo
Blocked by: —
Parent: [map](../map.md)

## Question

What is a **custom rule**? The user-defined override sits at the top of signal priority (see [Field classification](05-field-classification.md)). Decide:

- **Matcher.** CSS selector, label regex, name/id regex, or a combination. Does it pierce shadow roots and frames? Is it scoped to an origin or global?
- **Action.** Force a field type (extending the built-in dictionary), set a fixed value, or run a generator template. Templates must cover real-delivery emails: plus-address `me+{seed}@company.com` and catch-all `{romaji}@qa.company.jp`. Do templates read person-record fields? Must rule output still respect [Person record and constraints](10-person-record-and-constraints.md): never re-roll, format step, report adjusted?
- **Ordering.** Precedence among several matching rules, and how a split group (zip 3+4, 姓/名) is targeted.
- **Report.** How the fill report shows `decidedBy: rule` (rule name or id) and how a rule that never matches is surfaced.

## Answer

Resolved 2026-11-28 (grilling).

- **Two kinds of custom rule.**
  - **Field rule:** a matcher plus exactly one action:
    - `type`: a built-in `FieldType`, with an optional `part` and an optional `format`. The value still comes from the person record and goes through the format step.
    - `value`: a value template.
    - `skip`: leave the field untouched.
  - **Record override:** whitelisted record key (`email`, `username`, `company`, `phone`) = value template. No DOM matcher. The service worker applies it when it builds the record, so it becomes the canonical value. Every matching field (including email-confirm), every frame and same-person fills stay consistent. Name and address can't be overridden, to protect the record's consistency.
- **Value templates.**
  - Closed placeholder set:
    - `{seed}`: short base36 form of the record seed.
    - `{digits:N}`: N digits, seeded from the record.
    - `{date}`: `YYYYMMDD` from the injected clock.
    - `{given}` `{family}`: Hepburn, lowercase.
    - `{givenKanji}` `{familyKanji}` `{givenKana}` `{familyKana}`: render empty in EN.
  - No expressions, filters or case transforms. A fixed value is a template with no placeholders.
  - Rejected when the rule is saved: unknown placeholders, and an override that references its own key.
  - Examples: `me+{seed}@company.com`, `{given}.{family}{digits:2}@qa.company.jp`.
- **`value` output.**
  - Rendered in the content script from the record, then written literally, with no format step.
  - `maxlength`: truncated and reported `filled (adjusted: truncated)`.
  - `pattern` or `:invalid`: reported `filled (invalid)`, with no retry.
  - Select, radio and ARIA select: match the option value, then the option text, exactly after NFKC normalisation. If nothing matches, the result is `failed (rule: no option "X")`, never a random option.
  - Checkbox: `on`/`off`/`true`/`false`/`1`/`0`; anything else is a save-time error.
  - An `email` override must render to a valid email, checked when it is saved.
- **`format` on `type` rules.** Takes the "explicit label hint" slot (rank 1) in the format-step order:
  - `script`: katakana or hiragana.
  - `width`: full or half.
  - `hyphens`: on or off.
  - `date`: a date pattern.
  - Only the options that apply to the field type are offered.
- **Matcher.**
  - Conditions: `selector`, `label`, `name`. At least one is required, and all of them must hold.
  - `selector` is tested with `el.matches()` on each field the walker visits. It reaches open and closed shadow DOM and every frame, but it can't cross a shadow boundary.
  - `label` is tested against the classifier's normalised label.
  - `name` is tested against `name`, then `id`.
  - Text forms: plain text means contains, after normalisation. `/…/` is a case-insensitive regex. An invalid regex is a save-time error.
- **Scope.**
  - Each rule has an optional `sites` list of host patterns: `*.` covers the domain and its subdomains, scheme and port are optional, and paths are not supported.
  - Patterns are matched against the **top-level tab origin**, the same key Locale selection uses. An empty list means global.
  - Record overrides can be site-scoped.
  - Grouping rules into profiles is left to [Per-site profiles](16-per-site-profiles.md).
- **Order.**
  - Site-scoped rules are checked before global ones. Within each tier the user's list order decides (drag to reorder), and the first match wins. Record overrides follow the same order per key.
  - A matching field rule bypasses the classifier, and the field gets `decidedBy: rule`.
  - Fill-scope skips still apply: disabled, readonly, invisible and `type=hidden` fields are never filled.
  - Disabled rules (`enabled: false`) are ignored by both the fill and the report.
  - A `type` rule that assigns a JA-only type forces JA, like the classifier does.
- **Split groups.**
  - With an explicit `part`, there is one rule per member, and the group size is the highest part seen.
  - A `type` rule without `part` that matches several fields in one form makes them one split group. Parts follow DOM order, checked against `maxlength`.
  - `value` rules never split: each matched field gets the whole value.
  - If a rule claims only some members of a group the classifier would have formed, the rule wins for those fields and the rest are classified normally.
- **Report.**
  - Each rule has a stable `id` (UUID) and a `name`. A blank name is generated from the matcher and action.
  - Per field: `decidedBy: rule` with the rule name, plus the id in the copied JSON. Outcomes: `filled (rule: X)`, `skipped (rule: X)`, `failed (rule: no option "X")`.
  - A Record section lists the overrides applied (`email ← override "QA catch-all"`).
  - A Rules section lists site-scoped rules for this origin that matched no field, and overrides that were shadowed. Global rules that didn't match are not listed.
  - A selector that throws at runtime is reported once as a rule error, and the fill continues.
  - No match counters or last-matched dates are stored.
