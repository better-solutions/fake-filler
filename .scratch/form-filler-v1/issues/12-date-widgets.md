# 12 — Date widgets

**What to build:** Date inputs from the component libraries and the common standalone date-picker libraries receive the record's date in the format they display, without the form submitting, and flatpickr's read-only input is set through its own API. Decisions: [UI-library widget driving](../../form-filler/issues/02-ui-library-widget-driving.md), [Fill engine spike](../../form-filler/issues/09-fill-engine-spike.md), [UI-library adapter coverage](../../form-filler/issues/11-ui-library-adapter-coverage.md).

**Blocked by:** 10 — Shadow DOM + frames + grant; 11 — Generic ARIA driver + component-library adapters

**Status:** done

- [x] Text-date path: format from the placeholder; otherwise probe with 31 December to find the format that round-trips, then write the real date; commit on Enter/change/blur with submission suppressed.
- [x] Covered: antd, Element Plus, MUI X picker hidden input, Vuetify date input, react-datepicker, jQuery UI Datepicker, bootstrap-datepicker, Pikaday, vanillajs-datepicker (detection + text-date path).
- [x] flatpickr: the only MAIN-world adapter — SW runs `executeScript({world: 'MAIN'})` on that frame, calls `setDate(date, true)`, then verifies the DOM; uses the same frame access as the main fill.
- [x] Browser-mode tests incl. the DD/MM vs MM/DD probe case; flatpickr covered in e2e.

**Notes from implementation:**

- Date widgets take the ISO date like a native `type=date`; the adapter renders it. A date widget whose classification yields no date gets the generic date.
- The probe is 31 December of the wanted year in each of 9 candidates (preferred order first — year first on a `lang=ja` page, else US — times `/`, `-`, `.`). The display order is read back from how the widget shows the probe, so lenient parsers (Element Plus accepts `12/31/1990` and shows `1990-12-31`) still verify.
- Commit is `beforeinput` over a full selection → native setter → `input` → Enter (submit suppressed) → `change` → blur. `beforeinput` is what Vuetify's segmented mask needs. vanillajs-datepicker gets Escape before Enter, because its Enter on an open calendar picks the focused day.
- Detection markers: `.react-datepicker__input-container`, `input.hasDatepicker` (jQuery UI), `input.datepicker-input` (vanillajs), and bootstrap-datepicker's documented markup (`[data-provide=datepicker]`, `.input-group.date`, `input.datepicker`).
- Known gaps:
  - Pikaday marks its input only with an aria-label it sets on the first draw. Before that, the input is filled as plain text.
  - A widget that keeps text it cannot parse (jQuery UI) takes the first probe as written, so its order is the preferred one.
  - Date ranges and Element Plus time/datetime editors are skipped as unsupported. MUI X/antd time pickers share the date roots and would fail the probe rather than skip.
- flatpickr: the engine marks the input with `data-fake-filler-main-world`, then the SW runs `flatpickrSetDateInPage` with `executeScript({world:'MAIN'})` on the sender's frame. It passes a `Date`, not the string, because the instance parses strings with its own `dateFormat`. With `altInput`, the alt input is the field and the hidden original is a companion of the widget. The original's name keys the field.
