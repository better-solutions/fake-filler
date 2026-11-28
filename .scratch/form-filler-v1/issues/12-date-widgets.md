# 12 — Date widgets

**What to build:** Date inputs from the component libraries and the common standalone date-picker libraries receive the record's date in the format they display, without the form submitting, and flatpickr's read-only input is set through its own API. Decisions: [UI-library widget driving](../../form-filler/issues/02-ui-library-widget-driving.md), [Fill engine spike](../../form-filler/issues/09-fill-engine-spike.md), [UI-library adapter coverage](../../form-filler/issues/11-ui-library-adapter-coverage.md).

**Blocked by:** 10 — Shadow DOM + frames + grant; 11 — Generic ARIA driver + component-library adapters

**Status:** ready-for-agent

- [ ] Text-date path: format from the placeholder; otherwise probe with 31 December to find the format that round-trips, then write the real date; commit on Enter/change/blur with submission suppressed.
- [ ] Covered: antd, Element Plus, MUI X picker hidden input, Vuetify date input, react-datepicker, jQuery UI Datepicker, bootstrap-datepicker, Pikaday, vanillajs-datepicker (detection + text-date path).
- [ ] flatpickr: the only MAIN-world adapter — SW runs `executeScript({world: 'MAIN'})` on that frame, calls `setDate(date, true)`, then verifies the DOM; uses the same frame access as the main fill.
- [ ] Browser-mode tests incl. the DD/MM vs MM/DD probe case; flatpickr covered in e2e.
