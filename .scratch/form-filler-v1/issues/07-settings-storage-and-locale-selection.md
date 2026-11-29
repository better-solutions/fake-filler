# 07 — Settings storage + locale selection

**What to build:** A user sets the locale per site from the popup's `origin · EN | JA` control or via "Fill as JA/EN", and later fills on that origin use it; other origins fall back to the global default. Settings survive restarts, are validated and migrate between versions. Decisions: [Locale selection](../../form-filler/issues/06-locale-selection.md), [Permissions and storage](../../form-filler/issues/12-permissions-and-storage.md), [Team config sharing](../../form-filler/issues/18-team-config-sharing.md) (storage shape).

**Blocked by:** 04 — JA record + JA dictionary

**Status:** done

- [x] `storage.local` holds one versioned object shaped for later layers: `{ schemaVersion, personal: { rules, overrides, settings }, team: null, disabledTeamRuleIds }`; valibot parse on read; parse failure falls back to defaults and logs; migrations keyed by `schemaVersion`.
- [x] Personal settings are optional (unset = inherit): `defaultLocale`, `safePhones`, `siteLocales` (exact origin → locale).
- [x] Locale precedence: per-site (top-level tab origin) > global default (EN); JA upgrade still wins and is never saved.
- [x] Popup header: segmented EN | JA saves immediately; reset shown only when a setting is saved; otherwise muted "EN (default)".
- [x] "Fill page as JA/EN" writes the per-site setting, then fills.
- [x] `safePhones` from storage is passed to `fillPage({ safePhones })`, which already forwards it to the format step (ticket 06).
- [x] Node tests: schema, migrations, locale resolution. E2E: set JA in popup, fill, reload, fill again → JA.

**Notes from implementation:**

- `src/shared/settings.ts` holds the stored shape (`StoredConfigSchema`, `schemaVersion` 1, key `config` in `storage.local`), `readConfig` (migrate step by step → valibot parse; no version, a newer version, a missing or throwing step or an invalid result fall back to the defaults and log; `updateConfig` refuses to overwrite settings from a newer version), locale resolution (`requestedLocale`, `siteLocaleOf`, `defaultLocaleOf`, `originOf`), `withSiteLocale` (unset = reset) and `loadConfig` / `updateConfig` over an injected `storage.local`-like area.
- `personal.rules` / `overrides` are `unknown[]` placeholders and `team` is `null` until tickets 14 and 18 tighten them; `MIGRATIONS` is empty until the first shape change. The migration chain is node-tested with an injected chain.
- `fillPage` reads the tab's top-level origin from `tabs.get(tabId).url`, loads the settings and asks for `requestedLocale`; `resolveLocale` still upgrades to JA and the upgrade is never written. Option `fillAs` ("Fill page as JA/EN") saves the site locale first, then fills with it. Ticket 09 wires the commands and menu items to `fillPage(tabId, { fillAs })`; the e2e hook already takes `fillAs`. With no tab URL (no `activeTab` grant), a fill-as fill logs and fills without saving — check when 09 wires the commands.
- Stored `safePhones` is forwarded unless the caller pins it (the e2e hook does).
- Popup header: origin host · EN | JA (`aria-pressed` on the saved one), "Reset" when saved, else muted "EN (default)". It follows `storage.local` changes while open. On pages without an origin (or a closed tab) the control is hidden.
