# 08 — Popup fill report

**What to build:** After any fill the popup shows a complete, readable report for the tab's last fill, lets the user jump to a field on the page, and copies the whole report as JSON for sharing. Decisions: [Trigger UX and fill scope](../../form-filler/issues/07-trigger-ux-and-fill-scope.md), [Permissions and storage](../../form-filler/issues/12-permissions-and-storage.md).

**Blocked by:** 02 — EN person record + classifier core

**Status:** done

- [x] Rows: label, `fieldType`, `decidedBy`, value, outcome (filled / generic / adjusted / invalid / skipped: reason / failed: reason).
- [x] Header: "Last fill · /path · N min ago", locale line (with upgrade reason when upgraded), record seed.
- [x] Clicking a row scrolls to the field and flashes it.
- [x] "Copy as JSON" via `navigator.clipboard` from the popup click.
- [x] `storage.session` per tab `{record, report}` kept across navigation until the next fill or tab close (`tabs.onRemoved`); default access level.
- [x] Report snapshot normalisation helper for tests (drop tab/frame ids and timings, key frames by fixture path, sort by frame then DOM order). Frame keying/sorting lands with ticket 10; reports are top-frame only today.
- [x] E2E: popup opened by URL shows the report of the last fill.
