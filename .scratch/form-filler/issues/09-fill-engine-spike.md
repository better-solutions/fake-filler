# Fill engine spike

Type: prototype
Status: resolved
Assignee: Si Thu Hpyo
Blocked by: 01, 02, 03
Parent: [map](../map.md)

## Question

Does the fill approach the research points to actually work end-to-end? Build a throwaway content script + tiny fixture pages (React with react-hook-form, Vue 3 v-model, Angular reactive form, one MUI select + one Ant Design date picker, one open shadow root, one same-origin iframe) and react to it together. Decide: the fill-engine strategy for v1 (world, event sequence, widget adapters vs generic ARIA strategy, frame fan-out).

Also verify (unknowns from [Shadow DOM and iframes in MV3](03-shadow-dom-and-iframes-in-mv3.md)): does `executeScript({allFrames:true})` skip frames lacking permission or reject the whole call; does programmatic injection reach `about:blank` frames; behaviour in sandboxed opaque-origin frames.

Also verify (open risks from [Framework input fill mechanics](01-framework-input-fill-mechanics.md)): synthetic focus vs real focus; frameworks reverting/reformatting values; masked/keyboard-driven inputs; dependent selects (e.g. country → prefecture) needing await + retry.

Also verify (from [UI-library widget driving](02-ui-library-widget-driving.md)): date-widget display-format detection (wrong day/month order parses silently); antd Select real-row click path; virtualized option lists; whether Vuetify autofill path holds on the team's Vuetify version.

Also respect (from [Locale selection](06-locale-selection.md)): pipeline order classify all frames → resolve locale (JA upgrade on any JA-only field in any frame) → generate one record → fill; locale keyed by top-level tab origin.

Also respect (from [Trigger UX and fill scope](07-trigger-ux-and-fill-scope.md)):
- Check the skip rules: disabled, readonly unless a widget adapter owns it, `checkVisibility()`, never `type=hidden`.
- Verify that Enter sent to a date-text widget does not submit the form.
- Test the closest-`<form>` walk across shadow hosts.

Also build on (from [Tech stack](08-tech-stack.md)): scaffold the spike with WXT, as an unlisted injected script. Use Vitest browser mode or Playwright with the unpacked build to drive the fixtures, so that the throwaway harness hints at the real test setup.

## Resolution

The research approach holds end-to-end (React 19 + RHF, Vue 3.5, Angular 22, MUI 9, antd 6, Vuetify 4.3, Element Plus 2.14, Chromium 159). v1 fill-engine strategy:

- **World and events.** Run in the ISOLATED world only. Use the proto setter + focus → input → change → blur/focusout for text; `click()` for checkbox/radio; `option.selected` + input/change for select. This worked unchanged for all three frameworks, including Vue `.lazy` and Angular `updateOn:'blur'`. Real focus is used where `focus()` takes; otherwise fall back to synthetic focus events (seen in a sandboxed frame, where the fill still worked).
- **Verify.** Read the DOM back after every fill. If the setter path doesn't stick (key-driven masks), fall back to typing per character with keydown/keypress/input/keyup.
- **Waits** (user decision). Settle for two animation frames per field. Poll with a timeout only where needed: an empty dependent select (observed ~410 ms, cap 2 s), widget popups, and date commits.
- **Widgets.** Use adapters keyed by DOM detection, with the generic ARIA driver as the fallback:
  - MUI Select: inject into the hidden native input (option `value`, not label), then the UI path.
  - Vuetify select: untrusted-event autofill injection, then the UI path.
  - antd Select: click the `.ant-select-item-option` row. The generic ARIA path fails on the mock listbox.
  - Element Plus select: the generic pointer sequence.
  - Detection must give each widget root to a single adapter. Without that, Vuetify's `role=combobox` div was detected twice.
- **Text dates (antd / Element Plus)** (user decision). Format comes from the placeholder when it has one. Otherwise, probe with 1990-12-31 to find the format that round-trips, then write the real date. "First format that sticks" silently stored 1990-05-04 for 1990-04-05 on a DD/MM picker. Enter on the date input did not submit the form.
- **Virtualized lists** (user decision). If the select is searchable, type the wanted value and click the match. Otherwise pick a rendered row and flag "inconsistent with record" in the report. antd rendered only 10 of 47 rows.
- **Shadow DOM.** The `openOrClosedShadowRoot` walker handles open, closed and nested roots. The closest-`<form>` walk across shadow hosts works.
- **Frames.** `executeScript({allFrames})` does **not** reject when a frame lacks permission; it silently skips that frame. Diff `webNavigation.getAllFrames` against the `InjectionResult` frameIds to list the frames for "Grant access" (needs the `webNavigation` permission). Injection reached same-origin, `about:blank`, `srcdoc` and sandboxed opaque-origin frames (matched by URL).
- **Pipeline.** Classify all frames → resolve locale → one record → fill per `frameId`. Implemented this way and working.
- **Not verified:** a grant from `activeTab` alone (the runner used `host_permissions`). This moves to [Permissions and storage](12-permissions-and-storage.md).

Prototype: branch `prototype/fill-engine-spike` (commit 0216b2c), `prototypes/fill-engine-spike/` — the README has the full observed matrix; `pnpm spike` reruns it.
