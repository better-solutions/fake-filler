# Framework input fill mechanics

Type: research
Status: resolved
Blocked by: —
Parent: [map](../map.md)

## Question

How must a content script set values so **React, Vue (2/3), and Angular** controlled/bound inputs register the change in app state (not just the DOM)? Cover input, textarea, select, checkbox, radio, date/number inputs. Specifically:

- The native value-setter trick (`HTMLInputElement.prototype` value descriptor) vs setting `.value`, and why React's value tracker needs it.
- Required event sequence (focus, keydown/input/change, blur) per framework — Vue `v-model.lazy`, Angular `ngModel` / reactive forms + touched/dirty, React `onChange`/`onBlur` validation libs (react-hook-form, Formik).
- MV3 ISOLATED vs MAIN world: what works from isolated world (events cross worlds?), when `world: "MAIN"` is required.
- How existing tools do it (Fake Filler source, Testing Library `user-event`/`fireEvent`, Playwright `fill`).

## Answer

- Fill from the default **ISOLATED** world. No framework detection and no `world: "MAIN"` are needed for native controls. Each world has its own DOM wrappers, so React's per-instance `value` override isn't visible there and React still detects the change. Events still cross worlds.
- Text, number, date and textarea fields: send `focus`+`focusin`, set the value with the prototype `value` setter, then send `input` (bubbles, composed), `change` (bubbles), and `blur`+`focusout` (bubbles).
- Checkbox and radio: call `el.click()` only when the state differs. React listens to `click`; Vue and Angular listen to `change`. Select: set `option.selected`, then send `input` and `change` (React only listens to `change` here).
- Send both `blur` and `focusout`. React `onBlur` (react-hook-form and Formik touched) only fires from `focusout`; Angular `onTouched` and `updateOn:'blur'` only fire from `blur`. Fake Filler never sends `focusout`.
- MAIN is needed only for a future per-widget adapter that must read framework internals.

[findings](../research/framework-input-fill-mechanics.md)
