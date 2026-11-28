# Playwright shortcut grants activeTab?

Type: task (AFK)
Status: resolved
Assignee: Si Thu Hpyo
Blocked by: —
Parent: [map](../map.md)

## Question

In a Playwright run on the unpacked extension (new headless, and also headed), does `page.keyboard.press('Alt+Shift+F')` fire `chrome.commands.onCommand` and grant `activeTab` for the tab? Use a build with **no** `host_permissions` (throwaway, on top of the `prototype/fill-engine-spike` harness).

Record:
- Does `onCommand` fire?
- After it fires, does `executeScript({allFrames})` reach the top frame and the same-origin, `about:blank` and `srcdoc` child frames?
- Does the result differ between headless and headed?

This decides whether the activeTab-only e2e test from [Testing strategy](13-testing-strategy.md) is automated (second no-host-permissions build) or becomes the scripted manual check `pnpm e2e:manual`.

## Resolution

**No. Playwright keyboard input does not fire `chrome.commands.onCommand`, so `activeTab` is never granted.** The activeTab-only test becomes the scripted manual check `pnpm e2e:manual`, the fallback already chosen in [Testing strategy](13-testing-strategy.md).

Observed with the `NO_HOST=1` build (`host_permissions: []`, permissions `scripting`/`activeTab`/`webNavigation`). Bundled Chromium, macOS, `frames.html`. Headless (new) and headed gave the same result:

- **Shortcut is registered.** `chrome.commands.getAll()` → `fill=⌥⇧F`.
- **Keys reach the page.** A capture-phase `keydown` listener saw `Alt+Shift+KeyF` for each attempt: `press('Alt+Shift+F')`, `press('Alt+Shift+KeyF')`, and an explicit `down`/`up` sequence.
- **`onCommand` never fired** (2 s wait per attempt). CDP `Input.dispatchKeyEvent` sends keys to the renderer, so they never reach the browser's accelerator handling, where extension commands live.
- **No grant.** `executeScript({allFrames})` from the SW failed before and after the presses with `Cannot access contents of the page. Extension manifest must request permission to access the respective host.`
- **So frame reach is still unverified.** It remains unknown whether `activeTab` alone reaches the same-origin, `about:blank` and `srcdoc` child frames. `pnpm e2e:manual` (headed, a human presses the shortcut, then asserts) is now the only check, and it runs before each release.

Side findings for the e2e harness:
- Without host or `tabs` permission, `tab.url` is hidden, so the SW can't find the tab by URL. Use the newest active tab, or have the content side report its own id.
- Functions passed to `executeScript({func})` from a tsx-run script break with `__name is not defined` (esbuild keepNames). Inject with `files` or pre-built functions instead.

Prototype: branch `prototype/activetab-shortcut` (commit 78f9896, on top of the fill-engine spike), `prototypes/fill-engine-spike/run-activetab.ts`. Rerun: `NO_HOST=1 wxt build && tsx run-activetab.ts both`.
