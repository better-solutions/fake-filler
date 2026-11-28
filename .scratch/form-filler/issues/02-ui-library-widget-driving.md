# UI-library widget driving

Type: research
Status: resolved
Blocked by: —
Parent: [map](../map.md)

## Question

How can a content script reliably fill **non-native UI-lib widgets** — selects, autocompletes/comboboxes, date pickers — in MUI, Ant Design, Vuetify, Element Plus (and Angular Material)? For each: DOM/ARIA structure to detect the widget, whether it wraps a hidden native input, and the minimal interaction (simulated pointer/keyboard events, opening portals/popovers and clicking an option) that updates component state. Is there a generic ARIA-combobox/listbox strategy that covers most libs, and where does it break?

## Answer

Use a generic ARIA-combobox engine plus thin per-library adapters, with value injection tried first.
- **Value injection:** MUI Select's hidden native input, the MUI X picker hidden input and Vuetify's untrusted-event "autofill" all commit a value from a native-setter write plus `input`/`change`. Text date inputs (antd, Element Plus, matDatepicker, v-date-input) commit on Enter, `change` or blur, provided the value is in the display format.
- **Generic path:** `[role=combobox]` → open with the full pointer sequence (MUI/antd/Vuetify open on mousedown; Element Plus/mat-select on click) → `aria-controls` → body portal → click `[role=option]` → verify.
- **Where it breaks:** antd's virtual Select (the `role=option` nodes are a hidden mock; click `.ant-select-item-option`), virtualized lists generally, Cascader (menu levels), MUI Autocomplete's clearOnBlur, date-format discovery.
[findings](../research/ui-library-widget-driving.md)
