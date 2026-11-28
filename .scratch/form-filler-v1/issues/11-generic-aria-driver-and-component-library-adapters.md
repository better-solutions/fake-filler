# 11 — Generic ARIA driver + component-library adapters

**What to build:** Selects and autocompletes from MUI 9, Ant Design 6, Vuetify 4 and Element Plus 2 are filled with the record's value; unknown libraries with proper ARIA comboboxes work through a generic driver; unsupported widgets are skipped and reported. Decisions: [UI-library widget driving](../../form-filler/issues/02-ui-library-widget-driving.md), [Fill engine spike](../../form-filler/issues/09-fill-engine-spike.md), [UI-library adapter coverage](../../form-filler/issues/11-ui-library-adapter-coverage.md).

**Blocked by:** 03 — Native controls on React/Vue/Angular

**Status:** done

- [x] Adapter registry keyed by DOM detection; each widget root owned by exactly one adapter; no version sniffing.
- [x] Generic ARIA combobox driver: full pointer sequence to open → `aria-controls` → body portal → click `[role=option]` → verify.
- [x] Adapters: MUI Select (hidden native input by option value, then UI path), MUI Autocomplete (incl. clearOnBlur), antd Select (click `.ant-select-item-option`), Vuetify (autofill injection, then UI path), Element Plus (pointer sequence).
- [x] Multi-select (incl. native `<select multiple>`): clear, then pick one — the record value if it matches, else random flagged generic.
- [x] Fallback chain: adapter + verify → generic once + verify → Escape closes popups, report `failed: <adapter> → generic`; unknown libraries go straight to generic with `decidedBy: generic-aria`.
- [x] Skip + report "unsupported widget": Cascader, calendar-only pickers, time pickers, sliders, rating, color, upload, hand-rolled dropdowns without ARIA.
- [x] Fixture + browser-mode fill test per library and widget kind.

**Notes from implementation:**

- Until the person record lands (v1 02), "the record's value" is the fill placeholder, so most picks are random and reported `generic`.
- Lib date widgets (`.ant-picker`, `.el-date-editor`, `.v-date-input`, MUI X pickers) are skipped as `unsupported widget: date widget` until 12.
- Known gaps from review:
  - MUI Select's hidden-input path guesses that `value` is the lowercased label.
  - Verification is a substring match.
  - A multi-select's result isn't checked to hold exactly one value.
  - No fixtures for slider, color picker, upload, time picker or `v-combobox`.
