# 11 — Generic ARIA driver + component-library adapters

**What to build:** Selects and autocompletes from MUI 9, Ant Design 6, Vuetify 4 and Element Plus 2 are filled with the record's value; unknown libraries with proper ARIA comboboxes work through a generic driver; unsupported widgets are skipped and reported. Decisions: [UI-library widget driving](../../form-filler/issues/02-ui-library-widget-driving.md), [Fill engine spike](../../form-filler/issues/09-fill-engine-spike.md), [UI-library adapter coverage](../../form-filler/issues/11-ui-library-adapter-coverage.md).

**Blocked by:** 03 — Native controls on React/Vue/Angular

**Status:** ready-for-agent

- [ ] Adapter registry keyed by DOM detection; each widget root owned by exactly one adapter; no version sniffing.
- [ ] Generic ARIA combobox driver: full pointer sequence to open → `aria-controls` → body portal → click `[role=option]` → verify.
- [ ] Adapters: MUI Select (hidden native input by option value, then UI path), MUI Autocomplete (incl. clearOnBlur), antd Select (click `.ant-select-item-option`), Vuetify (autofill injection, then UI path), Element Plus (pointer sequence).
- [ ] Multi-select (incl. native `<select multiple>`): clear, then pick one — the record value if it matches, else random flagged generic.
- [ ] Fallback chain: adapter + verify → generic once + verify → Escape closes popups, report `failed: <adapter> → generic`; unknown libraries go straight to generic with `decidedBy: generic-aria`.
- [ ] Skip + report "unsupported widget": Cascader, calendar-only pickers, time pickers, sliders, rating, color, upload, hand-rolled dropdowns without ARIA.
- [ ] Fixture + browser-mode fill test per library and widget kind.
