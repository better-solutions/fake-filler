# 20 — Re-fill from seed tool

**What to build:** A user pastes a record seed from someone's fill report into the options page Tools page, picks EN/JA and a target tab, and the tab is filled with the person record rebuilt from that seed under their current rules. Decisions: [Options page](../../form-filler/issues/19-options-page.md), [Person record and constraints](../../form-filler/issues/10-person-record-and-constraints.md).

**Blocked by:** 17 — Settings + Granted origins pages

**Status:** ready-for-agent

- [ ] Tools page: seed input, EN | JA, target-tab picker, Fill.
- [ ] Record rebuilt from the seed via `generate`; the user's current rules and overrides apply (copy notes that results can differ from the original reporter's).
- [ ] Options page has no activeTab grant: only tabs whose origin is granted are selectable; others shown disabled with a pointer to "Grant access" in the fill report.
- [ ] The tab's session record and report are replaced as for a normal fill.
- [ ] E2E: seed from one fill reproduces the same values on a fresh tab.
