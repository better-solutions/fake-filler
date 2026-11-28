# 02 — EN person record + classifier core

**What to build:** Filling an English signup form produces one internally consistent EN identity across all fields, and the popup report shows each field's `fieldType`, `decidedBy` signal and the record seed. Decisions: [Field classification](../../form-filler/issues/05-field-classification.md), [Person record and constraints](../../form-filler/issues/10-person-record-and-constraints.md).

**Blocked by:** 01 — Walking skeleton

**Status:** ready-for-agent

- [ ] Seedable `generate` module running only in the service worker, with one shared PRNG, an injected clock and `@faker-js/faker` pinned to an exact version (`fakerEN` only).
- [ ] SW builds the whole canonical EN record once per fill: name, gender, birthdate (age 20–65), email `{given}.{family}{2 digits}@example.com`, username, phone in 555-0100–555-0199, US address with state-matching ZIP and country "United States", company fields, password seed, record seed.
- [ ] Record validated by a valibot schema.
- [ ] Classifier outputs `{fieldType, part?, formatHints, decidedBy}` using first-signal-wins priority: `autocomplete` > input `type` > label (label/aria-label/labelledby/nearby text/table cell) > name/id > placeholder.
- [ ] EN dictionary entries for the v1 taxonomy (no payment); short tokens match only a whole label or whole id segment.
- [ ] Unmatched fields fill generically by input type and are reported `generic`.
- [ ] Node tests: snapshots for a few seeds; record schema passes. Browser-mode tests: classifier priority and `decidedBy` on DOM snippets.
- [ ] E2E: EN signup fixture filled; normalised report snapshot.
