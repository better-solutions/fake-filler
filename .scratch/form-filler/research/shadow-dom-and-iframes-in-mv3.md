# Shadow DOM and iframes in MV3

Ticket: [03](../issues/03-shadow-dom-and-iframes-in-mv3.md) · Sources: developer.chrome.com, MDN, WHATWG DOM/HTML (fetched 2026-11-28).
Labels: **[doc]** = stated by a primary source · **[inferred]** = my reading of the docs · **[verify]** = not stated anywhere I could find; test it in a prototype.

## Recommendation

1. **Shadow-root traversal: one recursive walker in the content script, using `chrome.dom.openOrClosedShadowRoot(el)` on every element.** It returns open *and* closed roots, and `null` when there is no root. `chrome.dom` is one of the APIs a content script can call directly, so no messaging is needed. Walk `root → elements → (shadow root if any) → children`, and fill the controls found at any depth. Dispatch `input`/`change` with `bubbles: true, composed: true` so framework listeners outside the shadow tree receive them.
2. **Frame fan-out: driven by the service worker and triggered by the user. Do not rely on static `content_scripts`.** On the trigger (action click, shortcut or context menu), the service worker:
   1. generates **one person record** (a consistent JA/EN identity) for the fill;
   2. calls `chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files: ['filler.js'] })`. The result is an `InjectionResult[]`, one per frame injected, each with a `frameId` and `documentId`;
   3. sends the record to each of those frames with `chrome.tabs.sendMessage(tabId, { record, ... }, { frameId })`, or `documentId` to guard against navigation. Each frame fills its own document and replies with a per-frame report (fields filled or skipped), and the service worker combines the replies.
   - Address frames by `frameId` and do not broadcast. A broadcast `sendMessage` (no `frameId`) fires `onMessage` in every frame, but it resolves with a single response, so per-frame results would be lost.
   - Alternative: a single `executeScript({ func, args: [record] })` call. This works, but it ties the engine to an inlined function. Prefer the injected file plus messaging.
3. **The person record is generated in the service worker, once per fill command.** No frame generates data. This is the only place that sees every frame, so the kanji/kana/zip/prefecture fields stay consistent across, for example, a parent form and an embedded address iframe. Per-field randomness that is not identity (such as a free-text comment) can stay local to a frame.
4. **Permissions: `activeTab` + `scripting` is enough for the top frame and same-origin frames. Cross-origin iframes need `host_permissions`** (or `optional_host_permissions` requested at runtime). For an internal QA tool, ship `optional_host_permissions: ["<all_urls>"]`, with an options-page toggle such as "fill cross-origin iframes". If the team accepts the install warning, ship `host_permissions: ["<all_urls>"]` instead. This feeds the map's open "Permissions & privacy" item.
5. **Same-origin `about:blank`/`srcdoc` frames: also reach them from the parent.** When `iframe.contentDocument` is non-null, the frame is same-origin, so walk it from the parent's script. This is a fallback in case `executeScript` does not inject into those frames [verify]. Deduplicate by skipping documents that already have a filler instance, for example through a marker on the document.

## Shadow roots

- **open vs closed.** With `mode: "open"`, `el.shadowRoot` returns the root. With `"closed"`, `el.shadowRoot` is `null` and only the reference returned by `attachShadow()` reaches the root. [doc] https://developer.mozilla.org/en-US/docs/Web/API/Element/attachShadow
- **`chrome.dom.openOrClosedShadowRoot(element)`:** "Gets the open shadow root or the closed shadow root hosted by the specified element… If the element doesn't attach the shadow root, it will return null." The reference lists Chrome 88+. [doc] https://developer.chrome.com/docs/extensions/reference/api/dom
- **Content scripts can call `dom` directly**, together with `i18n`, `storage` and the `runtime` messaging subset. [doc] https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts
- **Declarative shadow DOM** (`<template shadowrootmode>`) produces ordinary shadow roots, so the same walker covers it. [doc] MDN attachShadow (section on declarative shadow DOM).
- **Hosts:** any valid custom element, plus `div`, `span`, `section`, `body`, `p`, `h1`–`h6` and a few other elements. Most UI libraries host shadow roots on custom elements. [doc] MDN attachShadow.
- **Events across the boundary.** `composed` controls whether an event "invokes listeners past a ShadowRoot node", and it defaults to `false` in `EventInit`. Listeners outside the tree see a retargeted `event.target` (the host). `composedPath()` hides nodes inside closed shadow trees. [doc] https://dom.spec.whatwg.org/#dom-event-composedpath. The HTML spec fires user-agent `input` events "with the bubbles and composed attributes initialized to true". [doc] https://html.spec.whatwg.org/multipage/input.html. Synthetic events should match: `new Event('input', { bubbles: true, composed: true })`.
- **`delegatesFocus`:** clicking a non-focusable part of the root focuses the first focusable element inside it. [doc] MDN. This matters only if the engine uses focus/click for widgets. It should focus the inner control directly.
- **Slots:** light-DOM children projected through `<slot>` stay in the light DOM. A walker that visits both the light children and the shadow root of every element sees every control exactly once. [inferred]
- **Iframes inside shadow roots** are still frames of the tab, so the frame fan-out reaches them. The walker should not try to cross into them. [inferred]

## Iframe kinds

| Kind | Reached by | Notes |
|---|---|---|
| **Top frame** | `executeScript` with `activeTab` | `activeTab` grants host permission "for the tab's main frame origin". [doc] https://developer.chrome.com/docs/extensions/develop/concepts/activeTab |
| **Same-origin child** | `executeScript({allFrames:true})` covered by the same grant [inferred]. The parent can also walk `iframe.contentDocument`. | `allFrames` "inject[s] into all frames within the tab". [doc] https://developer.chrome.com/docs/extensions/reference/api/scripting |
| **Cross-origin child** (Stripe, embedded forms, SSO) | Only with host permission for that frame's origin | `activeTab` is documented only for the main-frame origin. `executeScript` needs "host permissions for the pages to inject scripts into". [doc] scripting. Whether frames without permission are skipped silently or fail the whole call is not documented. The `insertCSS` docs say unsuccessful injections are ignored when several frames are targeted. [verify] |
| **`about:blank` / `srcdoc`** | Static scripts: `match_about_blank` / `match_origin_as_fallback`. Programmatic: [verify]. Fallback: walk from the parent through `contentDocument`. | Chrome matches these by "the origin of the initiator of the frame", meaning the frame that created or navigated it. `match_origin_as_fallback` covers `about:`, `data:`, `blob:` and `filesystem:`, needs a path of `*`, and wins over `match_about_blank`. `registerContentScripts.matchOriginAsFallback` is Chrome 119+. [doc] https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts#injecting-in-related-frames, https://developer.chrome.com/docs/extensions/reference/manifest/content-scripts. A `srcdoc` document's URL is `about:srcdoc`. [doc] https://html.spec.whatwg.org/multipage/iframe-embed-object.html |
| **Sandboxed** | [verify] | Without `allow-same-origin`, the content gets "a unique opaque origin", and forms and scripts are disabled unless `allow-forms` / `allow-scripts` are set. [doc] HTML spec, sandbox attribute. Chrome's extension docs do not mention sandboxed or opaque-origin frames. Two consequences: (a) the parent cannot reach `contentDocument` (cross-origin); (b) host-permission matching of an opaque origin is undocumented. Setting a field's `.value` does not need `allow-forms`, but submitting does. Treat as best-effort. |
| **Inserted dynamically / lazy-loaded** | Only if the frame exists and has loaded when the fill is triggered | `executeScript` runs once, at `document_idle` unless `injectImmediately` is set. [doc] scripting. A frame added later needs another trigger. Static `content_scripts` with `all_frames` would inject into new frames automatically, but that requires install-time host matches. Each frame is "checked independently for URL requirements". [doc] manifest/content-scripts |

**Frame identity.** `frameId` is 0 for the main frame and stays constant for the frame's lifetime. `documentId` changes when the frame navigates. [doc] https://developer.chrome.com/docs/extensions/reference/api/webNavigation, https://developer.chrome.com/docs/extensions/reference/api/runtime (MessageSender.frameId/documentId). `tabs.sendMessage` accepts `frameId` and, from Chrome 106, `documentId` to target one frame "instead of all frames in the tab". [doc] https://developer.chrome.com/docs/extensions/reference/api/tabs

**`webNavigation.getAllFrames`** lists the frames ahead of injection, but it needs the `webNavigation` permission, whose warning is "Read your browsing history". [doc] https://developer.chrome.com/docs/extensions/reference/permissions-list. Not needed: `InjectionResult[]` already gives the `frameId` of every frame that was injected. [doc] scripting.

## Permission implications

| Option | Reaches | Install warning | Fit |
|---|---|---|---|
| `activeTab` + `scripting` only | Top frame and same-origin frames, after a user gesture. Access is revoked when the tab navigates to another site. [doc] activeTab | None listed for `activeTab` or `scripting` [doc] permissions-list | Minimum. Misses cross-origin iframes. |
| + `optional_host_permissions: ["<all_urls>"]` | Adds cross-origin frames once the user grants permission at runtime. [doc] https://developer.chrome.com/docs/extensions/develop/concepts/declare-permissions | Asked at runtime | **Recommended v1.** |
| `host_permissions: ["<all_urls>"]` | Everything that is not restricted, plus the option of static `content_scripts` with `all_frames` | Install-time warning (wording not quoted in the docs I fetched) | Acceptable for internal QA if the team prefers no prompt. |

Restricted pages such as `chrome://` are never accessible. [doc] activeTab

## Open risks / verify in a prototype

1. **`executeScript({allFrames:true})` when only `activeTab` is granted and the page has cross-origin frames:** does the call partly succeed, skipping those frames, or reject? Not documented. Design for both: catch the error, and retry with `frameIds` taken from a first injection into the main frame, or prompt for optional host permission.
2. **Programmatic injection into `about:blank`/`srcdoc`/`data:` frames.** `chrome.scripting` has no `matchAboutBlank` flag. Confirm empirically, and keep the parent-side `contentDocument` walk as the fallback.
3. **Sandboxed frames with an opaque origin:** whether content scripts are injected at all is undocumented. Treat as best-effort and report "skipped" frames in the UI.
4. **`chrome.dom.openOrClosedShadowRoot` on closed roots whose host element is created in the MAIN world:** expected to work, because content scripts share the DOM, but verify with a closed-root fixture.
5. **Lazy (`loading="lazy"`) or not-yet-loaded iframes are skipped.** UX: show a "N frames filled / M skipped" summary.
6. **Many frames (ads) causing an injection storm.** `allFrames` injects into every frame. Make the filler cheap to load, and let frames with no fillable controls reply "0 filled" quickly.
