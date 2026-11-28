# 16 — Site-scoped rules + Sites view

**What to build:** A user scopes rules and overrides to sites with host patterns; on a matching site those rules run before global ones. The popup says how many site rules are active and links to the options page with that origin selected, where the Sites view shows the origin's locale, access and site rules with bulk enable/disable. Decisions: [Custom rule shape](../../form-filler/issues/15-custom-rule-shape.md), [Per-site profiles](../../form-filler/issues/16-per-site-profiles.md), [Options page](../../form-filler/issues/19-options-page.md).

**Blocked by:** 10 — Shadow DOM + frames + grant; 15 — Record overrides

**Status:** ready-for-agent

- [ ] Optional `sites` list on rules and overrides: `*.` covers the domain and subdomains, scheme and port optional, no paths (save-time error); matched against the top-level tab origin; empty = global.
- [ ] Evaluation: site tier before global tier, list order within each, first match wins (overrides per key).
- [ ] List shows numbered sticky tier headers (site / global) with drag only within a tier.
- [ ] Rail Sites list: origins from granted origins, per-site locales, the popup link and typed "+ origin…"; selecting one is the filter.
- [ ] Site header: origin, locale selector with source badge, "full access granted" / "activeTab only", "N site rules", Disable all / Enable all acting on shown site rules only; global tiers collapsed as "▸ then N global rules".
- [ ] Popup: "N site rules active for this site" (field rules + overrides) linking to options with `?origin=`.
- [ ] Report Rules section: site rules for this origin that matched no field.
