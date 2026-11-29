# 13 — Select libraries + virtual lists

**What to build:** Pages using Select2, Tom Select, Choices.js or react-select are filled correctly, long virtualized option lists still get the record value where possible, and a test fails whenever an adapter lacks a fixture. Decisions: [UI-library adapter coverage](../../form-filler/issues/11-ui-library-adapter-coverage.md), [Fill engine spike](../../form-filler/issues/09-fill-engine-spike.md), [Testing strategy](../../form-filler/issues/13-testing-strategy.md).

**Blocked by:** 11 — Generic ARIA driver + component-library adapters

**Status:** done

- [x] Select2, Tom Select, Choices.js: native setter on the original `<select>` + `change`.
- [x] react-select: generic combobox path with its own fixture.
- [x] Virtualized lists: searchable → type the value and click the match; otherwise pick a rendered row and report "inconsistent with record".
- [x] Coverage-matrix test fails if any registry adapter or listed library lacks a fixture and a fill test.
- [x] `pnpm test:latest`: manual drift check upgrading fixture libraries in a temp copy and running browser + e2e.

**Notes from implementation:**

- Adapters (`src/engine/widgets/select-libraries.ts`) own the library's widget; the original `<select>` is a companion that keys the field by its `name`. The native write (option match by label or value, multi cleared to one) goes first.
- Only Select2 re-renders on the original's `change`. Tom Select and Choices.js never read the original back, so when the widget does not show exactly the native pick, the same option is picked through the library's listbox (which writes the original too), and the result is verified on both.
- `key()` now sets the legacy `keyCode` for Backspace/Delete only (Tom Select switches on it). Enter stays without a keyCode: jQuery date pickers pick their highlighted day on a keyCode-13 Enter.
- Choices.js puts `role=listbox` on its single-select root, so the popup selector skips `.choices`.
- Generic ARIA driver: an editable combobox has its values deleted with Backspace in its empty input until its widget stops changing (react-select's multi listbox has no `aria-multiselectable`). Verification reads the widget scope — the largest ancestor holding no other control — instead of the combobox's parent.
- A list is virtualized when an option's `aria-setsize` exceeds the rendered rows (antd's mock listbox carries it). Unmatched, unsearchable and virtualized → `adjusted` with reason `inconsistent with record: …`.
- The coverage matrix (`src/engine/coverage-matrix.test.ts`) lists every covered library with its drivers, fixture and package; a fill test must use the fixture (import, or load a page that does) and name the driver.
- `pnpm test:latest` was not run here (needs the network); it never touches the working copy or lockfile.
