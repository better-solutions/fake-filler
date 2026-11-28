# 15 — Record overrides

**What to build:** A user defines a record override (e.g. email = `me+{seed}@company.com`) and every field, frame and same-person fill that uses that record value gets it consistently; the report lists applied and shadowed overrides. Decisions: [Custom rule shape](../../form-filler/issues/15-custom-rule-shape.md), [Options page](../../form-filler/issues/19-options-page.md).

**Blocked by:** 14 — Options shell + personal field rules

**Status:** ready-for-agent

- [ ] Overrides tab in the list; editor for key (`email`, `username`, `company`, `phone`) + value template with rendered sample.
- [ ] Save-time: unknown placeholders; an `email` override must render to a valid email.
- [ ] SW applies overrides when building the record, so the override is the canonical value (incl. email-confirm); first override per key in list order wins.
- [ ] Report: Record section (`email ← override "QA catch-all"`) and shadowed overrides.
- [ ] E2E: override applied across a cross-frame form and a same-person fill.
