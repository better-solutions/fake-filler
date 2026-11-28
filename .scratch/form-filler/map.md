# Map: Form Filler (Fake Filler–style, framework-aware, JA/EN data)

Label: wayfinder:map

## Destination

A **v1 spec** for a Chrome MV3 extension, used by an internal dev/QA team, that fills web forms with fake data — working correctly on framework-controlled inputs (React/Vue/Angular) and common UI-lib widgets — generating **Japanese or English** data. Map is done when every decision needed to build v1 is locked.

## Notes

- Domain: browser extension (Chrome MV3), content scripts, DOM/event semantics of React/Vue/Angular, fake-data generation, Japanese address/name conventions.
- Planning only — produce decisions, not code. Prototypes are throwaway.
- Language scope = **generated data only** (JA/EN). Extension UI is English.
- JA data must be **internally consistent**: kana matches kanji name, 〒zip matches prefecture/city.
- v1 control scope: native controls inside framework forms, UI-lib custom widgets (MUI / Ant Design / Vuetify / Element Plus …), Shadow DOM and iframes.
- Skills: `/grilling` + `/domain-modeling` for grilling tickets; `/research` for research; `/prototype` for prototypes.
- User styling/TS rules (global CLAUDE.md): Tailwind utilities only, no `any`, no type-assertion escapes — apply to any prototype code.
- Tracker: local markdown — tickets in `issues/`, research findings in `research/`.

## Decisions so far

<!-- one line per closed ticket: [title](issues/NN-slug.md) — gist -->
- [Field classification](issues/05-field-classification.md) — 4-group taxonomy (name+kana, contact/account, address, personal/org/misc; no payment); priority rule > autocomplete > type > label > name/id > placeholder; split groups by shared label + order + maxlength; unmatched → generic fill flagged in report; one merged normalised JA+EN dictionary, most-specific-first; output `{fieldType, part, formatHints, decidedBy}`.
- [Japanese fake data sources](issues/04-japanese-fake-data-sources.md) — vendored gimei `names.yml` subset (kanji/hiragana/katakana/romaji tuples, MIT); curated ~1–2k-row Japan Post `utf_ken_all.csv` subset for zip↔address; faker only for email/dates/English; own MIC-plan phone generator; width/kana/hyphen format options.
- [UI-library widget driving](issues/02-ui-library-widget-driving.md) — generic ARIA-combobox driver + thin per-lib adapters; try value injection on hidden inputs first; text date inputs commit on Enter/change/blur in display format; generic breaks on antd Select mock options, virtualized lists, Cascader, MUI Autocomplete.
- [Framework input fill mechanics](issues/01-framework-input-fill-mechanics.md) — default ISOLATED world; prototype value setter + focus/focusin → input → change → blur/focusout; checkbox/radio via `click()` when state differs; select via `option.selected` + input/change; MAIN world only for future framework-internal adapters.
- [Shadow DOM and iframes in MV3](issues/03-shadow-dom-and-iframes-in-mv3.md) — recursive walker via `chrome.dom.openOrClosedShadowRoot` + `composed` events; service worker generates one person record, injects `allFrames`, sends per `frameId`; cross-origin frames need host perms (`optional_host_permissions` at runtime).
- [Locale selection](issues/06-locale-selection.md) — one locale per record; JA-only field anywhere forces JA (beats EN, reported); per-site (exact origin, top-level tab, sticky override writes it) > global default EN; no auto-detect; popup indicator + reset.
- [Trigger UX and fill scope](issues/07-trigger-ux-and-fill-scope.md) — shortcut = whole page (all frames); toolbar → popup; context menu form/field/page/as-JA/EN; always overwrite; new person per page/form fill, field + "same person" reuse tab record (session storage); skip disabled/readonly/invisible/type=hidden; never submit; badge + fading outline + popup report (grant access, copy JSON); popup EN|JA per-origin control.
- [Tech stack](issues/08-tech-stack.md) — WXT + Svelte 5/Tailwind v4; strict TS + typescript-eslint (no any/`as`/`!`); valibot at boundaries; seedable SW-only `generate` module (fakerEN + vendored gimei/Japan Post as build-time JSON); Vitest node + browser mode, Playwright e2e on unpacked build; pnpm single package, Chrome ≥116.
- [Person record and constraints](issues/10-person-record-and-constraints.md) — SW builds the whole canonical record once per fill; content-script format step renders it per field (label hint > `pattern` probe > label script > full-width katakana default); record values are never re-rolled (shorter rendering, else truncate/clamp and report adjusted); password from a seed; sibling-aware address combining; Hepburn `yuta.sato@example.jp`/`.com`; realistic JA phones with a "Safe phone numbers" option, EN phones in 555-01XX; seed shown in report.
- [Fill engine spike](issues/09-fill-engine-spike.md) — research approach validated on React/Vue/Angular + MUI/antd/Vuetify/Element Plus; ISOLATED setter+events with DOM verify and per-char fallback; adapters over generic ARIA (antd rows); text dates use placeholder format, else a 31-Dec probe; virtual lists search, else rendered + flag; 2-rAF settle + targeted polls; allFrames silently skips unpermitted frames (diff via `getAllFrames`).
- [UI-library adapter coverage](issues/11-ui-library-adapter-coverage.md) — MUI 9/antd 6/Vuetify 4/Element Plus 2 + Select2/Tom Select/Choices.js/react-select + flatpickr (MAIN-world `setDate`)/react-datepicker/jQuery UI/bootstrap-datepicker/Pikaday/vanillajs-datepicker; must = select, autocomplete, text date; multi-select clear + pick one; skip cascader/calendar-only/no-ARIA; adapter → generic → report failed, no version sniffing.
- [Permissions and storage](issues/12-permissions-and-storage.md) — inject on trigger only (no declared content scripts; "Fill this field" = focused element in `info.frameId`); required `activeTab`/`scripting`/`contextMenus`/`storage`/`webNavigation`; optional `<all_urls>` granted per origin + Re-fill; settings `storage.local` versioned + valibot, no sync; `storage.session` per-tab `{record, report}` kept across navigation until next fill/tab close; no history/telemetry.
- [Testing strategy](issues/13-testing-strategy.md) — one multi-page Vite fixture app, cross-origin via `app.localhost`/`other.localhost`; node = generate/format/locale/schemas, browser mode = classifier + per-widget fill (open shadow, injected root getter), e2e = frames/closed shadow/flatpickr MAIN/grant/context menu via `--mode e2e` SW test hook; fixed seeds + injected clock + pinned faker, invariant sweep, normalised report snapshots + `#state` checks; no CI — `pnpm check` gate, 90%/75% coverage + adapter matrix test, manual `pnpm test:latest` drift check.
- [Playwright shortcut grants activeTab?](issues/14-playwright-shortcut-activetab.md) — no: Playwright keys reach the page but never fire `onCommand` (headless or headed), so activeTab-only frame reach is covered by the headed manual check `pnpm e2e:manual`; inject via `files`, find tab without `tab.url`.
- [storage.managed for team config](issues/17-storage-managed-for-team-config.md) — not v1: works unpacked but needs per-machine admin profile/registry (macOS `defaults write` silently ignored), stable ID via manifest `key`; v1 = valibot JSON export/import, managed revisited with Distribution as a defaults layer under local overrides.
- [Custom rule shape](issues/15-custom-rule-shape.md) — field rules (selector/label/name AND → `type` [+part/format] | `value` template | `skip`) + record overrides (email/username/company/phone, applied at record build); closed placeholder set (`{seed}`, `{digits:N}`, `{date}`, romaji/kanji/kana names); value written literally, unmatched option = failed; optional `sites` host patterns vs top-level origin; site rules before global, list order, first match wins; per-rule id+name in report, unused site rules + shadowed overrides surfaced.
- [Per-site profiles](issues/16-per-site-profiles.md) — no profile entity: per-site = `sites`-scoped rules/overrides + exact-origin locale (no pattern locale); Safe phones stays global (site `phone` override instead); auto-applied, popup shows "N site rules active" → options effective-match filter with bulk enable/disable of site rules only.
- [Team config sharing](issues/18-team-config-sharing.md) — JSON file (picker + paste) in a team repo; read-only team layer replaced whole on re-import + personal layer; precedence personal site > team site > personal global > team global; team carries rules/overrides/defaultLocale/safePhones/siteLocale seeds (personal wins, labelled mine/team/default), never grants; shared valibot schema, all-or-nothing validation, diff preview, ids kept; export flattened team+mine, emitted JSON Schema; name/exportedAt/hash in options + report, `source` link, 30-day hint.
- [Options page](issues/19-options-page.md) — site-first 3-pane: rail (All rules · Sites list = site filter with locale/access/bulk header · Team · Settings · Granted origins · Tools), middle Field rules|Overrides list with numbered sticky tiers, 🔒 team rows, drag within tier, right docked editor (team read-only + Duplicate); re-fill-from-seed kept under Tools (granted origins only).

## Not yet specified

- **Distribution to the team** — unpacked vs unlisted Web Store vs enterprise policy install; update channel. Enterprise force-install would hide the `webNavigation` install warning. If an enterprise/MDM channel lands, revisit `storage.managed` as a team-defaults layer, and a fetched config URL for the team layer (see [storage.managed for team config](issues/17-storage-managed-for-team-config.md)).
- **Rich text editors** (contenteditable: Quill, TipTap, CKEditor) — in scope but low priority; revisit once the core engine is settled.

## Out of scope

- Japanese-language extension UI — v1 localizes generated data only (user decision while charting).
- Firefox / Safari builds, npm library / test-runner API — destination is a Chrome MV3 extension.
- CI pipeline — v1 has no CI; `pnpm check` run locally is the gate (user decision in [Testing strategy](issues/13-testing-strategy.md)).
- Public Chrome Web Store polish (listing, public privacy policy, marketing) — audience is internal team.
