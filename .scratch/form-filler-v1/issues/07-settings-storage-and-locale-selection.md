# 07 — Settings storage + locale selection

**What to build:** A user sets the locale per site from the popup's `origin · EN | JA` control or via "Fill as JA/EN", and later fills on that origin use it; other origins fall back to the global default. Settings survive restarts, are validated and migrate between versions. Decisions: [Locale selection](../../form-filler/issues/06-locale-selection.md), [Permissions and storage](../../form-filler/issues/12-permissions-and-storage.md), [Team config sharing](../../form-filler/issues/18-team-config-sharing.md) (storage shape).

**Blocked by:** 04 — JA record + JA dictionary

**Status:** ready-for-agent

- [ ] `storage.local` holds one versioned object shaped for later layers: `{ schemaVersion, personal: { rules, overrides, settings }, team: null, disabledTeamRuleIds }`; valibot parse on read; parse failure falls back to defaults and logs; migrations keyed by `schemaVersion`.
- [ ] Personal settings are optional (unset = inherit): `defaultLocale`, `safePhones`, `siteLocales` (exact origin → locale).
- [ ] Locale precedence: per-site (top-level tab origin) > global default (EN); JA upgrade still wins and is never saved.
- [ ] Popup header: segmented EN | JA saves immediately; reset shown only when a setting is saved; otherwise muted "EN (default)".
- [ ] "Fill page as JA/EN" writes the per-site setting, then fills.
- [ ] `safePhones` from storage is passed to `fillPage({ safePhones })`, which already forwards it to the format step (ticket 06).
- [ ] Node tests: schema, migrations, locale resolution. E2E: set JA in popup, fill, reload, fill again → JA.
