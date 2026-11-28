# Research: Framework input fill mechanics (React / Vue / Angular, MV3)

Ticket: [01-framework-input-fill-mechanics](../issues/01-framework-input-fill-mechanics.md) · Sources fetched 2026-11-28 from `main`/`master` branches; line numbers refer to that snapshot and may drift.

## Summary / recommendation

**Run the fill engine in the default ISOLATED world. One sequence of synthetic DOM events, built from native setters, works for React, Vue 2/3 and Angular. No framework detection and no `world: "MAIN"` are needed for native controls.**

Per text-like field (`input` text/email/tel/url/password/search/number/date/time/month/week/datetime-local/color/range, `textarea`):

1. `focus` (FocusEvent, no bubbling) + `focusin` (bubbles)
2. Set the value through the **prototype setter**: `Object.getOwnPropertyDescriptor(HTMLInputElement.prototype | HTMLTextAreaElement.prototype, 'value').set.call(el, v)`
3. `input` (bubbles, composed)
4. `change` (bubbles)
5. `blur` (no bubbling) + `focusout` (bubbles)

Checkbox and radio: call `el.click()` only when the current state differs from the target state. The browser then fires the trusted-sequence `click → input → change` and toggles the control itself. Wrap the call in the same focus and blur events.

Select: set `option.selected` (or `select.value` through the `HTMLSelectElement.prototype` setter), then send `input` and `change`, wrapped in focus and blur.

Why every step matters:

| Step | Who needs it |
|---|---|
| `input` | React text `onChange`; Vue `v-model`; Angular `DefaultValueAccessor` and `NumberValueAccessor` |
| `change` | React `<select>`; Vue `.lazy`, checkbox, radio and select; Angular checkbox, radio and select |
| `focusout` | React `onBlur`, so react-hook-form and Formik mark the field touched and run onBlur validation |
| `blur` | Angular `onTouched` and `updateOn: 'blur'` commit |

Use `MAIN` only for a later per-widget adapter that must read framework internals: React fiber props, Vue `__vueParentComponent`, Angular `ng.*`. That is out of scope for native controls.

---

## 1. React

### The value tracker (and why "native setter" exists)
- On mount, React calls `track(node)`, which runs `Object.defineProperty(node, 'value' | 'checked', {...})` on the **element instance**. This wraps the prototype getter and setter so that every JS write to `.value` updates a private `currentValue` ([inputValueTracking.js L54-L104, L119-L130](https://github.com/facebook/react/blob/main/packages/react-dom-bindings/src/client/inputValueTracking.js#L54-L130)).
- When `input`/`change`/`click` arrives, `updateValueIfChanged` compares the DOM value against `tracker.getValue()`. React emits `onChange` **only if they differ** ([inputValueTracking.js L161+](https://github.com/facebook/react/blob/main/packages/react-dom-bindings/src/client/inputValueTracking.js#L161); [ChangeEventPlugin.js `getInstIfValueChanged` L112-L117](https://github.com/facebook/react/blob/main/packages/react-dom-bindings/src/events/plugins/ChangeEventPlugin.js#L112-L117)).
- Consequence **in the page's own world**: `el.value = 'x'` goes through React's instance setter, so the tracker already reads `'x'`. The following `input` event looks like "no change", and `onChange` never fires. The fix is to call the **prototype** setter (`HTMLInputElement.prototype`'s descriptor `.set.call(el, v)`), which skips the instance override. Testing Library does exactly this:
  - `setNativeValue` ([dom-testing-library events.js L106-L123](https://github.com/testing-library/dom-testing-library/blob/main/src/events.js#L106-L123))
  - user-event's interceptor, commented "React tracks the changes on element properties. This workaround tries to alter the DOM element without React noticing" ([user-event interceptor.ts L35-L45, L47-L95](https://github.com/testing-library/user-event/blob/main/src/document/interceptor.ts#L35-L95))

### Which native event React listens to, per control ([ChangeEventPlugin.js `extractEvents` L271-L298](https://github.com/facebook/react/blob/main/packages/react-dom-bindings/src/events/plugins/ChangeEventPlugin.js#L271-L298))

| Control | Native event → `onChange` | Tracker check? | Source |
|---|---|---|---|
| `select`, `input[type=file]` | `change` | **no** | `shouldUseChangeEvent` [L77-L83](https://github.com/facebook/react/blob/main/packages/react-dom-bindings/src/events/plugins/ChangeEventPlugin.js#L77-L83), [L119-L127](https://github.com/facebook/react/blob/main/packages/react-dom-bindings/src/events/plugins/ChangeEventPlugin.js#L119-L127) |
| text-like inputs incl. date/number/time/month/week/color/range, `textarea` | `input` **or** `change` | yes | [isTextInputElement.js](https://github.com/facebook/react/blob/main/packages/react-dom-bindings/src/events/isTextInputElement.js), [L252-L258](https://github.com/facebook/react/blob/main/packages/react-dom-bindings/src/events/plugins/ChangeEventPlugin.js#L252-L258) |
| checkbox, radio | `click` | yes (on `checked`) | `shouldUseClickEvent` [L231-L249](https://github.com/facebook/react/blob/main/packages/react-dom-bindings/src/events/plugins/ChangeEventPlugin.js#L231-L249) |

- For `select`, only `change` counts. Dispatching `input` alone does nothing for React.
- For checkbox and radio, React reacts to **`click`**, not `change`. A bare `change` event does not fire React `onChange` for checkboxes.

### onBlur → `focusout`
- React maps `focusout` → `onBlur` and `focusin` → `onFocus` ([DOMEventProperties.js L144-L145](https://github.com/facebook/react/blob/main/packages/react-dom-bindings/src/events/DOMEventProperties.js#L144-L145)). A synthetic non-bubbling `blur` does **not** reach React `onBlur`, so you must send `focusout`.
- **react-hook-form**: `register()`'s handler treats `event.type === 'blur' || 'focusout'` as a blur that sets `touchedFields` and runs onBlur/onTouched-mode validation ([createFormControl.ts L1458-L1460, L721-L732](https://github.com/react-hook-form/react-hook-form/blob/master/src/logic/createFormControl.ts#L1458-L1460); [constants.ts](https://github.com/react-hook-form/react-hook-form/blob/master/src/constants.ts)). The handler reads `event.target.value`/`checked`, so the DOM must already hold the new value when `input`/`change` fires.
- **Formik**: `handleBlur` → `executeBlur` → `setFieldTouched(field, true)` ([Formik.tsx L688-L709](https://github.com/jaredpalmer/formik/blob/main/packages/formik/src/Formik.tsx#L688-L709)). `executeChange` reads `target.value`/`checked`/`type` ([L603-L645](https://github.com/jaredpalmer/formik/blob/main/packages/formik/src/Formik.tsx#L603-L645)).

## 2. Vue 3 (`runtime-dom/src/directives/vModel.ts`)

| Directive | Listens on | Source |
|---|---|---|
| `vModelText` (input/textarea) | `input`; **`change` with `.lazy`**; also `change` when `.trim`/`.number` (to re-cast the DOM value) | [L61-L97](https://github.com/vuejs/core/blob/main/packages/runtime-dom/src/directives/vModel.ts#L61-L97) |
| `vModelCheckbox` | `change` (reads `el.checked`) | [L150-L160](https://github.com/vuejs/core/blob/main/packages/runtime-dom/src/directives/vModel.ts#L150-L160) |
| `vModelRadio` | `change` | [L216-L222](https://github.com/vuejs/core/blob/main/packages/runtime-dom/src/directives/vModel.ts#L216-L222) |
| `vModelSelect` | `change` (reads `option.selected`) | [L232-L245](https://github.com/vuejs/core/blob/main/packages/runtime-dom/src/directives/vModel.ts#L232-L245) |

- Vue does **not** patch `.value`, so a plain write works from any world. The handler reads `el.value` at event time.
- IME guard: while `el.composing` is true, `input` is ignored, and `compositionend` re-dispatches `input` ([L28-L37, L80](https://github.com/vuejs/core/blob/main/packages/runtime-dom/src/directives/vModel.ts#L28-L37)). **Never dispatch `compositionstart`**, or Vue swallows our `input`.
- Non-string `:value` / `true-value` bindings are stored as the `_value` expando and read via `getValue()` ([L352-L354](https://github.com/vuejs/core/blob/main/packages/runtime-dom/src/directives/vModel.ts#L352-L354)). Vue's own handler reads this in its own world, so we only need to pick the right DOM option or checkbox. We cannot *see* `_value` from ISOLATED (see §5), so a select bound to object values is filled by index/label, not by model value.
- `.number` / `type="number"` → `looseToNumber` cast ([L53-L57, L77-L78](https://github.com/vuejs/core/blob/main/packages/runtime-dom/src/directives/vModel.ts#L53-L78)).

## 3. Vue 2 (`src/platforms/web/compiler/directives/model.ts`)
- Text: `const event = lazy ? 'change' : type === 'range' ? RANGE_TOKEN : 'input'`. With `.trim`/`.number`, it also adds a `blur` → `$forceUpdate()` ([model.ts L137-L180](https://github.com/vuejs/vue/blob/main/src/platforms/web/compiler/directives/model.ts#L137-L180)).
- Checkbox `change` ([L66-L105](https://github.com/vuejs/vue/blob/main/src/platforms/web/compiler/directives/model.ts#L66-L105)), radio `change` ([L107-L117](https://github.com/vuejs/vue/blob/main/src/platforms/web/compiler/directives/model.ts#L107-L117)), select `change` ([L119-L135](https://github.com/vuejs/vue/blob/main/src/platforms/web/compiler/directives/model.ts#L119-L135)).
- Runtime: the same `composing` guard as Vue 3 ([runtime/directives/model.ts L38-L44, L132-L140](https://github.com/vuejs/vue/blob/main/src/platforms/web/runtime/directives/model.ts#L38-L44)).

## 4. Angular (`packages/forms/src/directives/*`)

| Accessor | Selector (abridged) | Host listeners | Source |
|---|---|---|---|
| `DefaultValueAccessor` | `input:not([type=checkbox])`, `textarea` with ngModel/formControl(Name) | `(input)`, `(blur)`→`onTouched`, `(compositionstart/end)` | [default_value_accessor.ts L86-L97](https://github.com/angular/angular/blob/main/packages/forms/src/directives/default_value_accessor.ts#L86-L97) |
| `NumberValueAccessor` | `input[type=number]` | `(input)`, `(blur)` | [number_value_accessor.ts L48-L50](https://github.com/angular/angular/blob/main/packages/forms/src/directives/number_value_accessor.ts#L48-L50) |
| `RangeValueAccessor` | `input[type=range]` | `(change)`, `(input)`, `(blur)` | [range_value_accessor.ts L48-L53](https://github.com/angular/angular/blob/main/packages/forms/src/directives/range_value_accessor.ts#L48-L53) |
| `CheckboxControlValueAccessor` | `input[type=checkbox]` | `(change)`→`checked`, `(blur)` | [checkbox_value_accessor.ts L47-L49](https://github.com/angular/angular/blob/main/packages/forms/src/directives/checkbox_value_accessor.ts#L47-L49) |
| `RadioControlValueAccessor` | `input[type=radio]` | `(change)`, `(blur)` | [radio_control_value_accessor.ts L124-L126](https://github.com/angular/angular/blob/main/packages/forms/src/directives/radio_control_value_accessor.ts#L124-L126) |
| `SelectControlValueAccessor` / `SelectMultiple…` | `select` / `select[multiple]` | `(change)`, `(blur)` | [select_control_value_accessor.ts L108-L110](https://github.com/angular/angular/blob/main/packages/forms/src/directives/select_control_value_accessor.ts#L108-L110), [select_multiple…ts L85-L87](https://github.com/angular/angular/blob/main/packages/forms/src/directives/select_multiple_control_value_accessor.ts#L85-L87) |

- **dirty / touched / updateOn** ([shared.ts L266-L290](https://github.com/angular/angular/blob/main/packages/forms/src/directives/shared.ts#L266-L290)):
  - A view change sets `_pendingDirty`. It commits immediately only when `updateOn === 'change'`, and `markAsDirty` runs on commit.
  - `blur` → `markAsTouched()`. When `updateOn: 'blur'`, the pending value is committed **only on blur**.
- Angular binds `(blur)` on the element itself, so it needs a real or synthetic `blur` event **on the target**. `focusout` alone does not trigger it. React is the opposite (`focusout` only). **Send both.**
- Selectors are type-specific (checkbox uses `change`, not `input`). Firing `input` and `change` on every control is safe, because each accessor ignores the event it doesn't bind.

## 5. MV3 ISOLATED vs MAIN world

- **The DOM is shared; JS objects are not.** Chromium's binding design states: "All worlds in one isolate share underlying C++ DOM objects, but each world has its own DOM wrappers… each world has its own global variable scope and prototype chains… no JavaScript objects are shared among the worlds" ([V8BindingDesign.md L132-L162](https://chromium.googlesource.com/chromium/src/+/main/third_party/blink/renderer/bindings/core/v8/V8BindingDesign.md)).
- Chrome's extension docs say the same: content scripts "live in an isolated world"; "Although the execution environments of content scripts and the pages that host them are isolated from each other, they share access to the page's DOM". In the `button.person_name` example, both worlds' `click` listeners fire and each sees its own expando ([content-scripts § Work in isolated worlds / Communication with the embedding page](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts#isolated_world)).
- **Events cross worlds.** An event dispatched from ISOLATED reaches the page's listeners, which is how React's root listener, Vue's `addEventListener` and Angular host listeners all receive it. `isTrusted` is `false` either way, the same as when dispatched from MAIN.
- **Consequence for React:** React's `Object.defineProperty(node,'value',…)` lives on the **main-world wrapper**. In ISOLATED, `el.value = v` already reaches the native setter, so the tracker stays stale and React sees the change. That is why Fake Filler's plain `element.value = …` works with React. Calling the prototype setter is therefore redundant in ISOLATED, but it is still recommended: it behaves identically and stays correct if the code is ever run in MAIN (e.g. tests, or a MAIN-world adapter).
- **Independent confirmation:** Playwright runs `fill`/`selectOption` in a CDP **isolated "utility" world** (`Page.createIsolatedWorld`) and does a plain `input.value = value` + `input` + `change` for date/time/color/range ([dom.ts `evaluateInUtility` L155-L160, `_fill` L629-L653](https://github.com/microsoft/playwright/blob/main/packages/playwright-core/src/server/dom.ts#L629-L653); [crPage.ts L513-L516](https://github.com/microsoft/playwright/blob/main/packages/playwright-core/src/server/chromium/crPage.ts#L513-L516); [injectedScript.ts L905-L927](https://github.com/microsoft/playwright/blob/main/packages/injected/src/injectedScript.ts#L905-L927)).
- **MAIN is required only to read page-JS state.** Examples:
  - React fiber/props expandos (`__reactProps$…`)
  - Vue `_value` / `__vueParentComponent`
  - Angular `ng.getComponent`
  - calling a UI library's own `onChange`
  - framework detection beyond DOM attributes. Angular stamps `ng-version`; React leaves no attribute, only expandos.
- MAIN is selected per injection via `scripting.executeScript({world:'MAIN'})` or the `world` key on content scripts ([scripting API `ExecutionWorld`](https://developer.chrome.com/docs/extensions/reference/api/scripting#type-ExecutionWorld): "ISOLATED… unique to this extension"; "MAIN… shared with the host page's JavaScript"). In MAIN, the page's CSP applies (content-scripts doc, CSP section), and the page can tamper with prototypes. This is a reason to keep the engine in ISOLATED.

## 6. Per-control-type notes

| Control | How to set | Events | Notes |
|---|---|---|---|
| text/email/tel/url/password/search, `textarea` | proto `value` setter | focus/focusin → input → change → blur/focusout | Use `HTMLTextAreaElement.prototype` for textarea (a different descriptor). |
| `number` | proto setter with a canonical numeric string (`"42"`, `"3.5"`) | same | HTML value sanitization turns an invalid float string into `""` ([HTML § number state](https://html.spec.whatwg.org/multipage/input.html#number-state-(type=number))). Respect `min`/`max`/`step` or the field stays `:invalid`. Angular converts with `NumberValueAccessor`; Vue with `looseToNumber`. |
| `date`/`time`/`month`/`week`/`datetime-local` | proto setter with an ISO-format string (`yyyy-mm-dd`, `HH:MM`, `yyyy-mm`, `yyyy-Www`, `yyyy-mm-ddTHH:MM`) | same | Non-conforming strings are sanitized to `""` ([HTML § date state](https://html.spec.whatwg.org/multipage/input.html#date-state-(type=date))). Playwright uses this same set-then-input/change path ([injectedScript.ts L912-L927](https://github.com/microsoft/playwright/blob/main/packages/injected/src/injectedScript.ts#L912-L927)). Fake Filler writes `yyyy-mm-ddTHH:MM` for `datetime-local` ([element-filler.ts L450-L452](https://github.com/FakeFiller/fake-filler-extension/blob/master/src/common/element-filler.ts#L450-L452)). Its `…Z` value only targets the obsolete `type=datetime` (L445-L446), which browsers treat as text. |
| `range`, `color` | proto setter | same | Angular range listens on both input and change. |
| checkbox | `el.click()` if `el.checked !== want` | focus → click() → blur/focusout | `click()` runs activation behavior: toggle, then the browser fires `input` and `change` ([HTML § checkbox state](https://html.spec.whatwg.org/multipage/input.html#checkbox-state-(type=checkbox))). This covers React (`click` + stale tracker), Vue and Angular (`change`). **Don't** set `.checked` and *also* dispatch a `MouseEvent('click')`, because the dispatched MouseEvent click itself runs activation behavior and toggles back ([DOM § dispatch, activation](https://dom.spec.whatwg.org/#concept-event-dispatch)). Playwright's `check()` also clicks, then verifies the state ([dom.ts L850-L870](https://github.com/microsoft/playwright/blob/main/packages/playwright-core/src/server/dom.ts#L850-L870)). |
| radio | `el.click()` on the chosen radio | same | You cannot uncheck a radio by clicking. Choose another radio in the same group. |
| `select` (single/multi) | `option.selected = true` (multi: clear the others first) | focus → input → change → blur/focusout | React needs **`change`** (no tracker). Playwright: `select.value = undefined; option.selected = true; input; change` ([injectedScript.ts L898-L901](https://github.com/microsoft/playwright/blob/main/packages/injected/src/injectedScript.ts#L898-L901)). Skip disabled and placeholder options. |
| `file` | out of scope | | |

## 7. What existing tools do

- **Fake Filler** (MV3, `scripting.executeScript` with no `world` → ISOLATED; [service_worker/index.ts L109-L116](https://github.com/FakeFiller/fake-filler-extension/blob/master/src/service_worker/index.ts#L109-L116)):
  - Sets `element.value` / `.checked` / `option.selected` directly, then optionally `fireEvents` dispatches plain `Event`s `input, click, change, blur` with `bubbles:true` ([element-filler.ts L36-L40](https://github.com/FakeFiller/fake-filler-extension/blob/master/src/common/element-filler.ts#L36-L40); checkbox [L412-L414](https://github.com/FakeFiller/fake-filler-extension/blob/master/src/common/element-filler.ts#L412-L414); select [L617-L668](https://github.com/FakeFiller/fake-filler-extension/blob/master/src/common/element-filler.ts#L617-L668)).
  - Gated by the `triggerClickEvents` option, which defaults to `true` ([helpers.ts L47](https://github.com/FakeFiller/fake-filler-extension/blob/master/src/common/helpers.ts#L47)).
  - React works only because of world isolation (§5). Its `click` is a plain `Event`, not a `MouseEvent`, so it doesn't toggle the checkbox, but React still sees a click with a stale tracker.
  - **Gaps:** no `focusout` (React `onBlur`, RHF/Formik touched never fire), no `focus`, and a `blur` event that bubbles (harmless).
- **Testing Library**:
  - `fireEvent.change(el, {target:{value}})` calls the prototype setter, then dispatches one event ([events.js L21-L48, L106-L123](https://github.com/testing-library/dom-testing-library/blob/main/src/events.js#L106-L123)).
  - `user-event` intercepts the `value` setter per element to keep React's tracker stale, simulates keystrokes, and adds React-17-specific value tracking ([interceptor.ts](https://github.com/testing-library/user-event/blob/main/src/document/interceptor.ts), [trackValue.ts L19-L57](https://github.com/testing-library/user-event/blob/main/src/document/trackValue.ts#L19-L57)).
  - Both run in the page/jsdom world, which is why they need the setter trick.
- **Playwright**:
  - For text-like inputs and textarea, it selects the text and uses `keyboard.insertText` (CDP, **trusted** input) ([dom.ts L643-L648](https://github.com/microsoft/playwright/blob/main/packages/playwright-core/src/server/dom.ts#L643-L648)).
  - For date-family, color and range, it sets the value and dispatches `input` (composed) and `change`.
  - `check()` performs a real click.
  - Everything runs in an isolated world.

## 8. Open risks

- **Untrusted events.** All our events have `isTrusted === false`. The three frameworks don't check it, but some anti-bot or masked-input code might. Trusted input would need `chrome.debugger` (CDP `Input.insertText`, as Playwright does), which shows a debugging banner. Defer that until a real case appears.
- **Keyboard-driven widgets.** Input masks (IMask, react-input-mask, Cleave), autocomplete/combobox and OTP fields often listen to `keydown`/`beforeinput` or rewrite the value on `input`. Native-control filling won't cover them, so they belong to the UI-library widget ticket. Possible mitigation: dispatch `beforeinput` with `inputType:'insertText'`, or simulate per-char typing as user-event does. Unverified.
- **Real vs synthetic focus.** Synthetic `focus`/`blur` don't move `document.activeElement`. Calling real `el.focus()`/`el.blur()` would, but may scroll, open popovers, or not fire when the window lacks OS focus (unverified). Recommendation is synthetic-only in v1. Prototype both against MUI/AntD date pickers.
- **Re-render reverts.** A controlled component may reject or format the value (e.g. a React state setter with formatting). Read back `el.value` after a microtask to detect "didn't stick" and report it.
- **Order and batching.** React 18 batches state updates. Filling field B before A's update commits is fine for independent fields, but dependent fields (country → prefecture select options) need an await and retry after `change`. This is relevant to JA address consistency.
- **Vue `_value` / object options.** These are invisible from ISOLATED, so object-valued selects can only be filled by choosing a DOM option. That is acceptable.
- **Angular `updateOn: 'submit'`.** The value is committed only on form submit. This is expected, but QA may perceive it as "not filled".
- **Line-number drift.** Citations point at `main`. Pin to commit SHAs if this doc is kept long-term.
