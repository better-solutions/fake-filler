# 02 — EN person record + classifier core

**What to build:** Filling an English signup form produces one internally consistent EN identity across all fields, and the popup report shows each field's `fieldType`, `decidedBy` signal and the record seed. Decisions: [Field classification](../../form-filler/issues/05-field-classification.md), [Person record and constraints](../../form-filler/issues/10-person-record-and-constraints.md).

**Blocked by:** 01 — Walking skeleton

**Status:** done

- [x] Seedable `generate` module running only in the service worker, with one shared PRNG, an injected clock and `@faker-js/faker` pinned to an exact version (`fakerEN` only).
- [x] SW builds the whole canonical EN record once per fill: name, gender, birthdate (age 20–65), email `{given}.{family}{2 digits}@example.com`, username, phone in 555-0100–555-0199, US address with state-matching ZIP and country "United States", company fields, password seed, record seed.
- [x] Record validated by a valibot schema.
- [x] Classifier outputs `{fieldType, part?, formatHints, decidedBy}` using first-signal-wins priority: `autocomplete` > input `type` > label (label/aria-label/labelledby/nearby text/table cell) > name/id > placeholder.
- [x] EN dictionary entries for the v1 taxonomy (no payment); short tokens match only a whole label or whole id segment.
- [x] Unmatched fields fill generically by input type and are reported `generic`.
- [x] Node tests: snapshots for a few seeds; record schema passes. Browser-mode tests: classifier priority and `decidedBy` on DOM snippets.
- [x] E2E: EN signup fixture filled; normalised report snapshot.

**Notes from implementation:**

- faker `en` (fakerEN's data) is driven through a custom `Randomizer` backed by the one shared sfc32 PRNG, so `Math.random` is never used. `en` has no state→ZIP table (only `en_US` has one), so `src/generate/us-states.ts` vendors the USPS 3-digit ZIP prefixes per state. Decision 10 says `en_US`, so the two documents disagree.
- A `state` field type was added for US address-level1 (the taxonomy only had `prefecture`). Ticket 04 must keep `state` out of the JA-only set that forces JA.
- The e2e test hook takes `{seed, now}`, because without a fixed date the birthdate and age in snapshots would drift.
- Unmatched fields report `fieldType`, `decidedBy` and outcome as `generic`. Checkboxes are never classified.
- Pulled forward and small: the format step already honours `datePattern` hints (06); `tests/e2e/report.ts` is the report normaliser (08 should reuse it); the tab session stores `record`.
- Known gaps from review:
  - With strict first-signal-wins, `passwordConfirm` (and `emailConfirm` on `type=email`) can't be reached, because input type outranks the confirm label. The filled value is right; the reported type is `password` / `email`. Open decision.
  - Free text is a fixed sentence, not generated at fill time.
  - The `target.kind` switch repeats across `detect.ts` / `fill-frame.ts`, and `src/shared/test-record.ts` (test-only) sits in `shared/`.
