# Trigger UX and fill scope

Type: grilling
Status: resolved
Assignee: Si Thu Hpyo
Blocked by: —
Parent: [map](../map.md)

## Question

How does a user invoke a fill and what does it touch? Settle: entry points (toolbar click, keyboard shortcut, context menu "fill this field" / "fill this form"); scope (whole page vs the form containing focus vs single field); overwrite already-filled fields or skip; hidden/disabled/readonly handling; whether to submit (no, presumably); and feedback to the user (badge, highlight, toast on fields it couldn't fill).

Also settle (from [Locale selection](06-locale-selection.md)): where the sticky per-fill locale override ("Fill JA" / "Fill EN") lives — shortcut, context menu, popup — and the popup's per-origin locale indicator + reset.

## Answer

Resolved 2026-11-28 (grilling).

- **Entry points:**
  - `chrome.commands` "Fill page" with a default key.
  - Unbound commands: "Fill page (same person)", "Fill page as JA", "Fill page as EN".
  - Toolbar click opens the **popup**.
  - Context menu: Fill this form / Fill this field / Fill page / — / Fill page as JA / Fill page as EN.
- **Scope:**
  - The shortcut and "Fill page" cover the whole page, all frames.
  - "Fill this form" uses the closest `<form>` ancestor, crossing shadow boundaries via `getRootNode().host`. If there is none, it fills the whole page and the report notes it.
  - "Fill this field" fills only that one field.
- **Overwrite:** always overwrite existing values, for every scope.
- **Person record lifetime:**
  - Every page or form fill generates a new record.
  - "Fill this field" and the "same person" actions reuse the tab's last record. It is kept in `chrome.storage.session`, keyed by tab and cleared when the tab closes; a new record is generated if none exists.
- **Skipped fields:**
  - Disabled fields (`disabled`, `aria-disabled`, disabled fieldset): skipped and reported.
  - Readonly fields: skipped unless a widget adapter owns them.
  - Invisible fields (`checkVisibility()` false): skipped. Hidden inputs that belong to a widget are reached only through its adapter.
  - `type=hidden`: never filled.
  - No "fill hidden fields" option; multi-step wizards re-trigger per step.
- **Never submits.** Enter is sent only to date-text widgets that commit on it, with form submission suppressed.
- **Feedback:**
  - Toolbar badge: fill count, coloured green / amber (generic or skipped) / red (failed). It clears on navigation.
  - In-page outline overlay, drawn in a closed shadow root, coloured by outcome, fading after about 2s. Failed and generic fields stay outlined until the next click or Esc.
  - Popup **fill report** for the tab's last fill: each field's label, `fieldType`, `decidedBy`, value and outcome (filled / generic / skipped: reason / failed: reason).
  - The report also shows the locale line with any upgrade reason, and the unreachable frames with a "Grant access" button that requests `optional_host_permissions`.
  - Clicking a report row scrolls to the field and flashes it. "Copy as JSON" is available.
  - No page toast.
- **Locale UI:**
  - The popup header shows `origin · EN | JA` as a segmented control. A change saves the per-site setting immediately. Reset appears only when a setting is saved; otherwise the header shows a muted "EN (default)".
  - "Fill as JA/EN" writes the per-site setting, then fills.
  - A JA upgrade is never saved; it appears only in the report.
- **Restricted pages** (chrome://, Web Store, PDF viewer): the badge shows "–" and the popup explains that the page can't be filled.
