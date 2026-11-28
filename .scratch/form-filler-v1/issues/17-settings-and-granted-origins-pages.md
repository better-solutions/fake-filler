# 17 — Settings + Granted origins pages

**What to build:** On the options page a user changes the default locale, toggles Safe phone numbers, edits or removes per-site locales, each showing where its value comes from, and revokes full access for any granted origin. Decisions: [Options page](../../form-filler/issues/19-options-page.md), [Locale selection](../../form-filler/issues/06-locale-selection.md), [Permissions and storage](../../form-filler/issues/12-permissions-and-storage.md).

**Blocked by:** 10 — Shadow DOM + frames + grant; 14 — Options shell + personal field rules

**Status:** ready-for-agent

- [ ] Settings page: default locale, Safe phone numbers, per-site locale table (add / change / remove); each with a `mine` / `default` source badge and reset to inherited.
- [ ] Granted origins page: list from `chrome.permissions.getAll`, Revoke per origin via `permissions.remove`; empty state.
- [ ] Changes are visible to the next fill and the popup without reload.
