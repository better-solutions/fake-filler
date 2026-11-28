# UI-library adapter coverage

Type: grilling
Status: resolved
Assignee: Si Thu Hpyo
Blocked by: —
Parent: [map](../map.md)

## Question

Which UI libraries (and versions) does v1 ship dedicated adapters for, beyond the generic ARIA-combobox driver — MUI, Ant Design, Vuetify, Element Plus, Angular Material, others your team uses? Per library, which widgets are must-have (select, autocomplete, date picker, cascader, virtualized select)? What's the fallback when a widget isn't covered (skip + report vs best-effort generic)? See [UI-library widget driving](02-ui-library-widget-driving.md).

From [Fill engine spike](09-fill-engine-spike.md), proven adapters: MUI Select, Vuetify select (autofill, on 4.3), antd Select rows, Element Plus select, antd/Element Plus text dates. Still needed: the team's actual library versions (e.g. Vuetify on older 3.x may lack autofill).

## Resolution

The team has no apps using a UI library yet, so coverage is based on how widely used each library is, not on current usage.

- **Component libraries:** MUI 9, Ant Design 6, Vuetify 4 and Element Plus 2, current majors only. The spike-proven adapters are kept. There is no version sniffing.
- **Select libraries:**
  - Select2, Tom Select and Choices.js: inject into the original `<select>` with the native setter, then dispatch `change`. jQuery handlers receive native events.
  - react-select: the generic combobox path plus its own fixture.
  - Bootstrap `.custom-select` / `.form-select` is a native select and is already covered.
- **Date picker libraries:**
  - react-datepicker, jQuery UI Datepicker, bootstrap-datepicker, Pikaday and vanillajs-datepicker are detection plus the existing text-date path (placeholder format, else the 31-Dec probe).
  - **flatpickr** (readonly input, state on the instance) is the first and only MAIN-world adapter (user decision). The SW runs `executeScript({world:'MAIN'})` on that frame and calls `el._flatpickr.setDate(date, true)`. The DOM is then verified. This is not a general MAIN-world bridge.
  - Native `type=date` is already covered.
- **Widgets per covered library:**
  - Must: single select, searchable/autocomplete select (including MUI Autocomplete clearOnBlur) and text date input.
  - Multi-select (including native `<select multiple>`): clear existing selections, then pick one option. That is the record value if it matches, else a random option, flagged "generic". This is consistent with always-overwrite.
- **Skip + report "unsupported widget":** Cascader, calendar-only pickers, time pickers, sliders, rating, color, upload, and hand-rolled dropdowns with no ARIA (user decision: no heuristic driver).
- **Fallback chain:**
  1. A detection adapter (single owner per widget root) fills, then verifies.
  2. On failure, the generic ARIA driver tries once and verifies.
  3. If that fails, Escape closes any popup and the report says `failed: <adapter> → generic`.
  - Libraries outside the list (Angular Material, PrimeVue, Quasar, Chakra…) go straight to the generic driver, with `decidedBy: generic-aria`.
- **Adding adapters later:** a new adapter is added when a real app needs one. Report lines are the signal.
