# UI-library widget driving (selects, autocompletes, date pickers)

Ticket: [02-ui-library-widget-driving](../issues/02-ui-library-widget-driving.md)
Sources: library source on GitHub (`master`/`main`/`dev` branches, read 2026-11-28) plus official docs and the WAI-ARIA APG. Line-level claims come from the source files linked in each section.

## Recommendation

**Build a generic ARIA engine with a small adapter layer on top.** Do not write one bespoke driver per library.

1. **Shortcut first ("value injection").** Several widgets keep a hidden or visually hidden native `<input>` whose `input`/`change` handler is wired to set the component's value. They added it for browser autofill. Setting that input's value through the native setter and dispatching a bubbling `input` (and `change`) event commits the value with no popup at all:
   - MUI `Select` (hidden `.MuiSelect-nativeInput`)
   - MUI X pickers (hidden input → `updateValueFromValueStr`)
   - Vuetify `v-select` / `v-autocomplete` (untrusted `input`/`change` is treated as autofill)
   - plain-text date inputs: antd `DatePicker`, Element Plus `el-date-picker`, Angular `matDatepicker`, Vuetify `v-date-input`. These need the value in the configured display format, followed by Enter/`change`/blur.
2. **Generic ARIA combobox driver** for everything else. This follows the APG combobox pattern:
   - Find `[role=combobox]` and open it: full pointer sequence on the trigger, with ArrowDown/Enter keydown as a fallback.
   - Resolve the popup through `aria-controls` (or `aria-owns`) → `document.getElementById`. It usually lives in a body-level portal.
   - Wait for `[role=option]:not([aria-disabled=true])` to appear, choose one, and dispatch `pointerdown → mousedown → pointerup → mouseup → click` on it.
   - Verify: `aria-expanded="false"` and the trigger text changed, or the hidden input value changed.
3. **Per-library adapters** handle only the cases where the generic driver breaks (next section). They plug in a selector override, an "option to click" resolver, or a date strategy. They are not full drivers.

### Where the generic ARIA strategy breaks

| Break | Library | Why / workaround |
|---|---|---|
| The `role=option` nodes are **not** the clickable ones | antd `Select` (virtual list is the default) | rc-select renders a 0×0 `role=listbox` "mock" list holding only a few `role=option` items for screen readers. The real rows are `.ant-select-item-option` divs with **no role** and an `onClick`. Click the `.ant-select-item-option` whose `title`/text matches, or disable the ARIA path for antd. |
| Options not in the DOM (virtualized) | antd `Select`, Element Plus `el-select-v2`, Vuetify with virtual scroll, MUI Autocomplete with a windowing listbox | Only the visible rows exist. Choose from the rendered options, or type to filter (searchable selects) and then pick. Don't scroll-hunt. |
| `aria-controls` present only while open | MUI Select, MUI Autocomplete, mat-select, rc-select | Read it **after** opening and wait for it. The APG allows this ("only needs to be set while the popup is visible"). |
| Typing text is not committing | MUI Autocomplete (`clearOnBlur` defaults to `!freeSolo`), mat-autocomplete with `requireSelection` | An option must be clicked, or highlighted with ArrowDown and committed with Enter. Typed text is wiped on blur. |
| Not a listbox | antd `Cascader` (`role=menu` + `menuitemcheckbox`, one column per level) | Walk the levels: click an item at each level until a leaf is reached. Needs an adapter. |
| Date pickers | all | There is no shared ARIA contract. MUI X uses `role=spinbutton` sections in a contenteditable. Others are plain text inputs plus a grid. Use value injection or text entry; clicking the calendar is a fallback only. |
| Multi-select | all | The popup stays open after a click. Close it with Escape or by blurring after picking N options. |
| Open/close animations, async/remote options | all | Options appear after a transition or a fetch. Use a MutationObserver with a timeout. Never pick synchronously after opening. |

The event sequence matters: libraries listen on different events. MUI Select and rc-select open on **mousedown** (left button, `button === 0`). Element Plus and mat-select open on **click**. Vuetify opens on mousedown of the control. Always dispatch the full sequence with `bubbles: true, composed: true, button: 0`, including `PointerEvent`s. That covers every library listed here.

---

## Per-library findings

### MUI — `Select`
Source: [SelectInput.js](https://github.com/mui/material-ui/blob/master/packages/mui-material/src/Select/SelectInput.js) · Docs: [Select API](https://mui.com/material-ui/api/select/)
- **Detection:** `div.MuiSelect-select[role=combobox][aria-haspopup=listbox]` inside `.MuiInputBase-root`. A sibling `input.MuiSelect-nativeInput[aria-hidden][tabindex=-1]` sits next to it.
- **Hidden native input: yes.** It carries `name`, and its `value` is the selected value (multiple values are joined with `,`). Its `onChange` ("Support autofill") looks up the child whose `value` equals `event.target.value` and calls `handleValueChange`. **Value injection works.** Set the value with the native `HTMLInputElement.prototype.value` setter, then dispatch a bubbling `input` event, which React's `onChange` listens to. Valid values come from `[role=option][data-value]` once the menu is open. The source alone does not show a way to read them while the menu is closed.
- **Event sequence (UI path):** `mousedown` (button 0) on the combobox opens the menu (`handleMouseDown`). It also adds a one-shot capture `mouseup` listener on the document that closes the menu if the mouseup lands outside the trigger and paper. Keyboard: Space, ArrowUp, ArrowDown or Enter on the combobox opens it. Options are `li[role=option][data-value][tabindex]`. `click` → `handleItemClick`, which requires the `tabindex` attribute. Selection also happens on `mouseup` when no pointerdown/mousedown was seen on the item.
- **Popup location:** a `Menu`/`Popover` portal appended to `document.body` (`.MuiPopover-root .MuiMenu-list[role=listbox]`, id taken from the combobox's `aria-controls`).

### MUI — `Autocomplete`
Source: [useAutocomplete.js](https://github.com/mui/material-ui/blob/master/packages/mui-material/src/useAutocomplete/useAutocomplete.js), [Autocomplete.js](https://github.com/mui/material-ui/blob/master/packages/mui-material/src/Autocomplete/Autocomplete.js) · Docs: [Autocomplete](https://mui.com/material-ui/react-autocomplete/)
- **Detection:** `.MuiAutocomplete-root` containing `input[role=combobox][aria-autocomplete]`. `aria-controls` = `${id}-listbox` while the listbox is available.
- **Hidden input: no.** The visible `<input>` holds only the *input text*, not the value.
- **Event sequence:** a `mousedown` (button 0) on the input opens the popup (`handleInputMouseDown`). Alternatively, typing (native-setter value + `input`) filters and opens. Options are `li[role=option][data-option-index]`; `click` → `handleOptionClick`. Keyboard: ArrowDown, then Enter selects the highlighted option. **Typed text alone does not commit.** `clearOnBlur` defaults to true unless `freeSolo` is set, so blur resets the text. `freeSolo` accepts Enter on typed text.
- **Popup location:** a `Popper` portal in `document.body` (`.MuiAutocomplete-popper .MuiAutocomplete-listbox`) unless `disablePortal` is set. The listbox `mousedown` is `preventDefault`ed so the input doesn't lose focus.

### MUI X — `DatePicker` (x-date-pickers)
Source: [useField.ts](https://github.com/mui/mui-x/blob/master/packages/x-date-pickers/src/internals/hooks/useField/useField.ts), [useFieldHiddenInputProps.ts](https://github.com/mui/mui-x/blob/master/packages/x-date-pickers/src/internals/hooks/useField/useFieldHiddenInputProps.ts), [useFieldSectionContentProps.ts](https://github.com/mui/mui-x/blob/master/packages/x-date-pickers/src/internals/hooks/useField/useFieldSectionContentProps.ts), [PickersInputBase.tsx](https://github.com/mui/mui-x/blob/master/packages/x-date-pickers/src/PickersTextField/PickersInputBase/PickersInputBase.tsx) · Docs: [Fields](https://mui.com/x/react-date-pickers/fields/), [v8→v9 migration](https://mui.com/x/migration/migration-pickers-v8/)
- **Detection:** `.MuiPickersInputBase-root` / `.MuiPickersSectionList-root` containing `span[role=spinbutton]` sections (`contenteditable`). On master the "accessible DOM structure" is the **only** structure (`enableAccessibleFieldDOMStructure` was removed). v6/v7, and v8 with that prop off, render a single `<input>` instead.
- **Hidden native input: yes.** `input.MuiPickersInputBase-input[aria-hidden=true]`. Its `onChange` calls `updateValueFromValueStr(value)`, which parses with `adapter.parse(str, format)`. **Value injection works** if the string matches the field's `format`. Infer the format from the empty-section placeholders (e.g. `MM/DD/YYYY`) or from the current value string.
- **Text entry alternative:** focus a section and dispatch a `paste` event with `clipboardData` text. `handlePaste` accepts a full date string or a per-section value. Typing per key into contenteditable sections is fragile.
- **Calendar:** the opening button (`aria-label` "Choose date…") opens a Popper or dialog; day buttons are `button[role=gridcell]`. Use only as a fallback. Mobile variants (`MobileDatePicker`, or `DatePicker` under `@media (pointer: coarse)`) open a modal dialog.

### Ant Design — `Select` (rc-select)
Source: [BaseSelect/index.tsx](https://github.com/react-component/select/blob/master/src/BaseSelect/index.tsx), [SelectInput/index.tsx](https://github.com/react-component/select/blob/master/src/SelectInput/index.tsx), [SelectInput/Input.tsx](https://github.com/react-component/select/blob/master/src/SelectInput/Input.tsx), [OptionList.tsx](https://github.com/react-component/select/blob/master/src/OptionList.tsx) · Docs: [Select](https://ant.design/components/select)
- **Detection:** `.ant-select` containing `input.ant-select-input[role=combobox][aria-haspopup=listbox]`, or `.ant-select-selection-search-input` in antd ≤5. `aria-controls`/`aria-owns` = `${id}_list` only while open.
- **Hidden native input: no** form-backed input. The combobox input is the search box (`readOnly` when `showSearch` is off).
- **Event sequence:** `mousedown` on the selector → `onInternalMouseDown` → `toggleOpen()`. Do **not** send a second mousedown, because it toggles the popup closed. Keyboard: Enter/Space/ArrowDown open it, and Enter selects the active option. Option rows: `div.ant-select-item.ant-select-item-option` with `title`; `click` → `onSelectValue`. `mousemove` sets the active row. The search path is native setter + `input` on the combobox input to filter, then click a row.
- **ARIA trap:** with `virtual` (default `true`), the `role=option` elements sit in a hidden 0×0 mock listbox ("Default virtual scrolling will create a mock element to simulate an accessible binding" — docs FAQ) and have **no click handlers**. The clickable rows have no role.
- **Popup location:** `@rc-component/trigger` portal. `getPopupContainer` defaults to `() => document.body`, giving `.ant-select-dropdown` in body. Apps often override it to a parent element.

### Ant Design — `DatePicker` (rc-picker)
Source: [SinglePicker.tsx](https://github.com/react-component/picker/blob/master/src/PickerInput/SinglePicker.tsx), [Selector/Input.tsx](https://github.com/react-component/picker/blob/master/src/PickerInput/Selector/Input.tsx), [useInputProps.ts](https://github.com/react-component/picker/blob/master/src/PickerInput/Selector/hooks/useInputProps.ts), [PanelBody.tsx](https://github.com/react-component/picker/blob/master/src/PickerPanel/PanelBody.tsx) · Docs: [DatePicker](https://ant.design/components/date-picker)
- **Detection:** `.ant-picker` containing `.ant-picker-input > input`. Range pickers have 2 inputs.
- **Hidden input: no.** The visible input is real text.
- **Text entry:** native setter + `input` → `onChange(text)` → parsed against each `format` (`generateConfig.locale.parse`). This updates the *calendar* value only. **Commit** with `keydown` Enter (`onSubmit` when `validateFormat`) or with blur/Tab (`flushFieldSubmit`). When `format` is a mask (`{type:'mask'}`), the plain `onChange` is a no-op: use a `paste` event with `clipboardData`. If `inputReadOnly` is set, text entry is blocked.
- **Calendar fallback:** focus or mousedown opens `.ant-picker-dropdown` (body portal). Cells are `td.ant-picker-cell[title="<formatted date>"]` with `onClick`; `.ant-picker-cell-in-view` marks the current month.

### Ant Design — `Cascader` (rc-cascader)
Source: [OptionList/Column.tsx](https://github.com/react-component/cascader/blob/master/src/OptionList/Column.tsx) · Docs: [Cascader](https://ant.design/components/cascader)
- **Detection:** `.ant-cascader` (built on rc-select's BaseSelect, so it opens the same way). The popup `.ant-cascader-dropdown` contains `ul.ant-cascader-menu[role=menu]` columns of `li.ant-cascader-menu-item[role=menuitemcheckbox][data-path-key]`.
- **Sequence:** `click` on an item opens the next column (`triggerOpenPath`). Clicking a leaf selects and closes. With `expandTrigger: 'hover'`, `mouseenter` expands. `data-path-key` encodes the full path. Needs an adapter: the generic listbox driver won't handle it.

### Vuetify 3 — `v-select` / `v-autocomplete`
Source: [VSelect.tsx](https://github.com/vuetifyjs/vuetify/blob/master/packages/vuetify/src/components/VSelect/VSelect.tsx), [VAutocomplete.tsx](https://github.com/vuetifyjs/vuetify/blob/master/packages/vuetify/src/components/VAutocomplete/VAutocomplete.tsx), [useAutofill.ts](https://github.com/vuetifyjs/vuetify/blob/master/packages/vuetify/src/components/VSelect/useAutofill.ts), [util/helpers.ts `isAutofill`](https://github.com/vuetifyjs/vuetify/blob/master/packages/vuetify/src/util/helpers.ts) · Docs: [Selects](https://vuetifyjs.com/en/components/selects/), [Autocompletes](https://vuetifyjs.com/en/components/autocompletes/), [v-menu API](https://vuetifyjs.com/en/api/v-menu/)
- **Detection:** `.v-select` / `.v-autocomplete` (`.v-input.v-text-field`) containing `input[role=combobox]`. `aria-controls` points at the menu.
- **Hidden native input: yes, form-only.** `input[type=hidden][name]`, one per selected value. Writing to it does nothing.
- **Value injection (recent master):** `isAutofill(e)` returns true for any `!e.isTrusted` event, or `:autofill`. In `v-select`, a synthetic `input` on the text input → `onModelUpdate` → `autofill(text)` selects the item whose **title or value** equals the text. `v-autocomplete` does the same on `change`. These came from autofill commits (latest seen 2026-09). **Older v3 releases may lack this**, so verify per version and fall back to the UI path.
- **UI path:** `mousedown` on the `.v-field` control (`onMousedown:control`) toggles the menu. Keyboard: Enter/Space/ArrowDown. Options are `.v-list-item[role=option]` in `.v-select__content` / `.v-autocomplete__content`; `click` → `select(item)`. For autocomplete: type with native setter + `input` to filter, then click.
- **Popup location:** VMenu teleports into a body-level `.v-overlay-container` unless `attach` is set.

### Vuetify 3 — `v-date-picker` / `v-date-input`
Source: [VDateInput.tsx](https://github.com/vuetifyjs/vuetify/blob/master/packages/vuetify/src/components/VDateInput/VDateInput.tsx), [VDatePickerMonth.tsx](https://github.com/vuetifyjs/vuetify/blob/master/packages/vuetify/src/components/VDatePicker/VDatePickerMonth.tsx) · Docs: [Date pickers](https://vuetifyjs.com/en/components/date-pickers/), [Date inputs](https://vuetifyjs.com/en/components/date-inputs/)
- `v-date-picker` is an **inline calendar** with no input. Day buttons are `.v-date-picker-month__day-btn` inside `[data-v-date="YYYY-MM-DD"]` (ISO) → `click` → `onDayClick`. The ISO attribute makes calendar clicking reliable for the current month. Navigate months with the header buttons.
- `v-date-input` (`.v-date-input`): a text field with segmented edit. **Text entry:** set the value, then `keydown` Enter. `onUserInput` reads `e.target.value`; `updateOn` covers `enter` and `blur` by default. Blur commits too, unless `relatedTarget` is inside `[data-v-date]`. Parsing follows the adapter or `inputFormat`.

### Element Plus — `el-select`
Source: [select.vue](https://github.com/element-plus/element-plus/blob/dev/packages/components/select/src/select.vue), [useSelect.ts](https://github.com/element-plus/element-plus/blob/dev/packages/components/select/src/useSelect.ts), [option.vue](https://github.com/element-plus/element-plus/blob/dev/packages/components/select/src/option.vue) · Docs: [Select](https://element-plus.org/en-US/component/select.html), [Virtualized Select](https://element-plus.org/en-US/component/select-v2.html)
- **Detection:** `.el-select` containing `.el-select__wrapper` and `input.el-select__input[role=combobox][aria-haspopup=listbox]` (`readonly` unless `filterable`). `aria-controls` = dropdown id.
- **Hidden native input: no.**
- **Event sequence:** `click` on `.el-select__wrapper` (`@click.prevent="toggleMenu"`) toggles the dropdown. **Mousedown alone does nothing.** Options are `li.el-select-dropdown__item[role=option]`; `@mousedown` + `@click.stop="selectOptionClick"`. Filterable: native setter + `input` → `onInput` → query (debounced when `remote`).
- **Popup location:** `el-tooltip` with `teleported` defaulting to `true`, so `.el-select__popper` is in a body-level popper container (or `append-to`). `el-select-v2` is virtualized: same as the antd caveat.

### Element Plus — `el-date-picker`
Source: [time-picker/src/common/picker.vue](https://github.com/element-plus/element-plus/blob/dev/packages/components/time-picker/src/common/picker.vue) · Docs: [DatePicker](https://element-plus.org/en-US/component/date-picker.html)
- **Detection:** `.el-date-editor` containing `input.el-input__inner`. Ranges use `.el-range-input` ×2.
- **Text entry:** `@input="onUserInput"` stores the text. `@change="handleChange"` parses it (`parseUserInput`, using the `format` prop) and commits if `isValidValue`. Enter (`handleKeydownInput`) also commits. **Sequence:** native setter → `input` → `change` (or Enter). Blocked when `editable=false` or `readonly`.
- **Calendar fallback:** the panel is teleported to body (`.el-picker__popper`); cells are `td` inside `.el-date-table`.

### Angular Material — `mat-select`
Source: [select.ts](https://github.com/angular/components/blob/main/src/material/select/select.ts), [select.html](https://github.com/angular/components/blob/main/src/material/select/select.html), [option.ts](https://github.com/angular/components/blob/main/src/material/core/option/option.ts) · Docs: [Select](https://material.angular.dev/components/select/overview), [CDK Overlay](https://material.angular.dev/cdk/overlay/overview)
- **Detection:** `mat-select.mat-mdc-select[role=combobox]` (the host element itself). `aria-controls` = `${id}-panel` while open.
- **Hidden native input: no** (`ControlValueAccessor` on the host).
- **Event sequence:** `click` on `.mat-mdc-select-trigger` → `open()`. Keyboard on the host: Enter/Space/ArrowDown open it; when open, Enter/Space select. Options are `mat-option.mat-mdc-option[role=option]`; host `(click)` → `_selectViaInteraction()`. Closing happens via the transparent backdrop or Escape. Zone.js patches `addEventListener`, so dispatched events trigger change detection.
- **Popup location:** a CDK overlay in the body-level `.cdk-overlay-container` (`.cdk-overlay-pane .mat-mdc-select-panel`), with `.cdk-overlay-transparent-backdrop`.

### Angular Material — `matDatepicker` / `mat-autocomplete`
Source: [datepicker-input-base.ts](https://github.com/angular/components/blob/main/src/material/datepicker/datepicker-input-base.ts), [autocomplete-trigger.ts](https://github.com/angular/components/blob/main/src/material/autocomplete/autocomplete-trigger.ts) · Docs: [Datepicker](https://material.angular.dev/components/datepicker/overview)
- **Datepicker:** a native `<input matInput [matDatepicker]>`. `(input)` → `_onInput` → `DateAdapter.parse(value, parse.dateInput)` → value and CVA update. `change`/`blur` emit `dateChange` and mark touched. **Sequence:** native setter → `input` → `change` → `blur`. The format depends on the app's `DateAdapter`/`MAT_DATE_FORMATS`; with `NativeDateAdapter` this is `Date.parse`, so ISO `YYYY-MM-DD` is safest. An unparseable value yields a `matDatepickerParse` error.
- **Autocomplete:** `input[role=combobox]` with host `(input)`, `(focusin)` and `(click)` that open the panel; `keydown` Enter selects the active option. Options are `mat-option` in `.cdk-overlay-container`. With `requireSelection`, typed text that isn't selected is reverted.

### WAI-ARIA APG reference
[Combobox pattern](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/) · [Listbox pattern](https://www.w3.org/WAI/ARIA/apg/patterns/listbox/)
- The combobox element has `role=combobox`. `aria-controls` refers to the popup and "only needs to be set while the popup is visible". `aria-expanded` is true when the popup is visible. `aria-activedescendant` points at the focused option. The implicit `aria-haspopup` is `listbox`; other popups are `grid`, `tree` or `dialog`.
- Keyboard: Down Arrow moves into or opens the popup. Alt+Down opens without moving focus. Enter accepts the selected suggestion.
- All libraries above follow the combobox half well enough to **detect** and **locate** the popup. The **option-activation** half (which element really handles clicks) is where they diverge.

---

## Open risks

1. **Version drift.** Every finding comes from current master. antd ≤5 class names differ (`.ant-select-selector`, `.ant-select-selection-search-input`). Vuetify's untrusted-event autofill is recent. MUI X v6–v8 can use the legacy single-`<input>` field. A fixture app per major version is needed (ties into the "Testing strategy" ticket).
2. **Value injection depends on internal behaviour.** MUI Select's native-input `onChange`, MUI X's hidden input and Vuetify's `isAutofill` exist for browser autofill and are not documented APIs. They could change without notice. Keep the UI-driven path as a fallback and verify after every fill.
3. **Date format discovery.** Text entry needs the widget's display format, and there is no generic way to read it. Heuristics: placeholder text, MUI X section placeholders, existing value, or a locale guess, then verify by reading the value back. Wrong-order day/month (JA `YYYY/MM/DD` vs US) can parse "successfully" to the wrong date.
4. **Virtualized and remote option lists.** The target option may not be rendered. The policy is to pick only from rendered or filtered options; this limits "realistic" values for long lists.
5. **Popup containers overridden by apps** (`getPopupContainer`, `attach`, `append-to`, `disablePortal`). The popup may be inside the widget, in another shadow root, or, rarely, in the parent frame. Resolve through `aria-controls` id lookup within the widget's root node (`getRootNode()`), not `document` only.
6. **Isolated-world events.** Content-script events have `isTrusted=false`. None of the click/select handlers reviewed check `isTrusted`; Vuetify uses it the other way, to *enable* autofill. Libraries outside this set might reject untrusted events. Unverified here.
7. **Timing.** Open/close transitions (Vuetify, Element Plus zoom, MUI Grow) and debounced remote search need observer-based waits with timeouts. Double-toggling (antd mousedown toggles; Element Plus click toggles) can close a popup that just opened.
8. **Mobile/touch variants.** MUI X switches to a modal picker on `pointer: coarse`, and Vuetify `v-date-input` behaves differently on mobile. Desktop Chrome QA should be fine, but responsive emulation may hit these branches.
