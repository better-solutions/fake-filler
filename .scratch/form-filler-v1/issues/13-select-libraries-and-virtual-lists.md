# 13 — Select libraries + virtual lists

**What to build:** Pages using Select2, Tom Select, Choices.js or react-select are filled correctly, long virtualized option lists still get the record value where possible, and a test fails whenever an adapter lacks a fixture. Decisions: [UI-library adapter coverage](../../form-filler/issues/11-ui-library-adapter-coverage.md), [Fill engine spike](../../form-filler/issues/09-fill-engine-spike.md), [Testing strategy](../../form-filler/issues/13-testing-strategy.md).

**Blocked by:** 11 — Generic ARIA driver + component-library adapters

**Status:** ready-for-agent

- [ ] Select2, Tom Select, Choices.js: native setter on the original `<select>` + `change`.
- [ ] react-select: generic combobox path with its own fixture.
- [ ] Virtualized lists: searchable → type the value and click the match; otherwise pick a rendered row and report "inconsistent with record".
- [ ] Coverage-matrix test fails if any registry adapter or listed library lacks a fixture and a fill test.
- [ ] `pnpm test:latest`: manual drift check upgrading fixture libraries in a temp copy and running browser + e2e.
