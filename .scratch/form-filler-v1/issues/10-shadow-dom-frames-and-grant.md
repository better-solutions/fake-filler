# 10 — Shadow DOM + frames + grant

**What to build:** A page fill reaches fields inside open and closed shadow roots and inside every reachable frame, all filled from one person record. Frames the extension can't reach are listed in the report with a "Grant access" button; after granting, Re-fill completes them with the same person. Decisions: [Shadow DOM and iframes in MV3](../../form-filler/issues/03-shadow-dom-and-iframes-in-mv3.md), [Fill engine spike](../../form-filler/issues/09-fill-engine-spike.md), [Permissions and storage](../../form-filler/issues/12-permissions-and-storage.md), [Playwright shortcut grants activeTab?](../../form-filler/issues/14-playwright-shortcut-activetab.md).

**Blocked by:** 03 — Native controls on React/Vue/Angular; 07 — Settings storage + locale selection; 08 — Popup fill report

**Status:** ready-for-agent

- [ ] Recursive walker with the shadow-root getter injected (`el.shadowRoot` in browser mode, `chrome.dom.openOrClosedShadowRoot` in the extension); events `composed: true`.
- [ ] Pipeline: inject `allFrames` → classify all frames → resolve locale (JA upgrade across frames) → one record → send to each `frameId` from the injection results → merge per-frame reports.
- [ ] Unreachable frames = `webNavigation.getAllFrames` minus injected frameIds; listed in the report by origin.
- [ ] "Grant access" requests `scheme://host/*` for all unreachable origins in one `permissions.request` from the popup click; then Re-fill reuses the tab's record.
- [ ] Find the tab without `tab.url` (newest active tab or content-reported id).
- [ ] E2E frame matrix: same-origin, cross-origin unpermitted (`other.localhost`), `about:blank`, `srcdoc`, sandboxed; closed shadow roots; grant → Re-fill same record.
- [ ] `pnpm e2e:manual`: headed, waits for a human to press the shortcut on a no-host-permission build, then asserts activeTab-only reach of same-origin, `about:blank` and `srcdoc` frames.
