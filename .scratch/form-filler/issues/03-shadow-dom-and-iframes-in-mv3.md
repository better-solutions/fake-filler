# Shadow DOM and iframes in MV3

Type: research
Status: resolved
Blocked by: —
Parent: [map](../map.md)

## Question

What can an MV3 content script reach inside **shadow roots** (open vs closed; `chrome.dom.openOrClosedShadowRoot`) and **iframes** (same-origin, cross-origin, `about:blank`/srcdoc, sandboxed)? What do `all_frames`, `match_about_blank`/`match_origin_as_fallback`, `chrome.scripting.executeScript({allFrames})` and host permissions imply? How should a fill command fan out across frames and be coordinated (who generates the shared person record)?

## Answer

- **Shadow DOM:** one recursive walker in the content script uses `chrome.dom.openOrClosedShadowRoot(el)` (open + closed, callable from content scripts) and dispatches `input`/`change` with `bubbles: true, composed: true`.
- **Frames:** on the user trigger, the service worker generates **one person record**, runs `chrome.scripting.executeScript({target:{tabId, allFrames:true}, files})`, then sends the record to each `frameId` from the `InjectionResult[]` (no broadcast) and combines the per-frame reports.
- **Permissions:** `activeTab` covers only the main-frame origin. Cross-origin iframes need host permission, so ship `optional_host_permissions: ["<all_urls>"]`. Same-origin `about:blank`/`srcdoc` frames can also be walked from the parent through `contentDocument`.
- **To test in a prototype:** whether `executeScript` partly fails on frames it lacks permission for, programmatic injection into `about:blank`, and sandboxed/opaque-origin frames. Iframes inserted after the trigger need a re-trigger.

[findings](../research/shadow-dom-and-iframes-in-mv3.md)
