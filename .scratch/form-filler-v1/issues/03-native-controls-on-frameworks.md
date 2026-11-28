# 03 — Native controls on React/Vue/Angular

**What to build:** Filling forms built with React (incl. react-hook-form), Vue (incl. `.lazy`) and Angular (incl. `updateOn: 'blur'`) updates each framework's model, not just the DOM, for text, number, date, textarea, checkbox, radio and select. Fields that must not be touched are skipped and reported. Decisions: [Framework input fill mechanics](../../form-filler/issues/01-framework-input-fill-mechanics.md), [Fill engine spike](../../form-filler/issues/09-fill-engine-spike.md), [Trigger UX and fill scope](../../form-filler/issues/07-trigger-ux-and-fill-scope.md).

**Blocked by:** 01 — Walking skeleton

**Status:** ready-for-agent

- [ ] Text-like fields: focus + focusin → prototype value setter → `input` (bubbles, composed) → `change` → `blur` + `focusout`; synthetic focus events when real focus doesn't take.
- [ ] Checkbox/radio via `click()` only when the state differs; select via `option.selected` + `input`/`change`.
- [ ] DOM read back after every fill; per-character typing fallback (keydown/keypress/input/keyup) when the setter path doesn't stick.
- [ ] Two-animation-frame settle per field; targeted polls with timeout (e.g. dependent select, cap 2 s).
- [ ] Skips: disabled (incl. `aria-disabled`, disabled fieldset), readonly (unless a widget adapter owns it), invisible (`checkVisibility()`), `type=hidden` — each reported with a reason. Always overwrite existing values; never submit.
- [ ] DOM narrowing via `instanceof` against the element's own window.
- [ ] React, Vue and Angular (JIT) fixtures render their model into `#state`; browser-mode fill tests assert `#state` per control type.
