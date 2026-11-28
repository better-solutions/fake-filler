# 09 — Entry points + fill scopes

**What to build:** Every way of starting a fill works — shortcut, unbound commands, context menu — with the right scope (page, form, field) and person-record lifetime, and the user sees results on the toolbar badge and as an in-page outline. Decisions: [Trigger UX and fill scope](../../form-filler/issues/07-trigger-ux-and-fill-scope.md), [Permissions and storage](../../form-filler/issues/12-permissions-and-storage.md).

**Blocked by:** 03 — Native controls on React/Vue/Angular; 08 — Popup fill report

**Status:** ready-for-agent

- [ ] Commands: "Fill page" (default key) plus unbound "Fill page (same person)", "Fill page as JA", "Fill page as EN".
- [ ] Context menu: Fill this form / Fill this field / Fill page / — / Fill page as JA / Fill page as EN.
- [ ] "Fill this form": closest `<form>` crossing shadow boundaries via `getRootNode().host`; none → page, noted in report.
- [ ] "Fill this field": inject only into `info.frameId`; target = deepest focused element via `shadowRoot.activeElement`; nothing focused → "no field under cursor".
- [ ] Record lifetime: new record per page/form fill; field and same-person fills reuse the tab's record from `storage.session`, generating one if none.
- [ ] Badge: fill count, green / amber (generic or skipped) / red (failed); clears on navigation; "–" on restricted pages (chrome://, Web Store, PDF viewer) with a popup explanation.
- [ ] Outline overlay in a closed shadow root coloured by outcome, fading after ~2 s; failed and generic stay until next click or Esc.
- [ ] Enter sent only to date-text widgets that commit on it, with form submission suppressed.
- [ ] E2E via the SW hook for each command/menu item; "Fill this field" via a real right-click (incl. inside a shadow root) then the handler with a synthetic `{menuItemId, frameId}`.
