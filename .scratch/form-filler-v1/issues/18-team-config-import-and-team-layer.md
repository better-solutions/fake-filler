# 18 — Team config import + team layer

**What to build:** A team member imports the team's config file (picked or pasted), reviews a diff, and gets the team's rules, overrides and setting defaults as a read-only layer beneath their own. They can turn team rules off for themselves or duplicate them to edit, see which layer each rule and setting comes from, notice when the config is stale, and remove it. Decisions: [Team config sharing](../../form-filler/issues/18-team-config-sharing.md), [Options page](../../form-filler/issues/19-options-page.md).

**Blocked by:** 16 — Site-scoped rules + Sites view; 17 — Settings + Granted origins pages

**Status:** done

- [x] File format `{format, schemaVersion, name, source?, exportedAt, rules, overrides, settings}` using the storage valibot schemas; `$schema` ignored; older files migrated, newer rejected ("This config needs a newer Form Filler").
- [x] All-or-nothing validation incl. every save-time rule check and duplicate ids, with path-level errors (`rules[4].matcher.label: invalid regex`).
- [x] Diff preview vs the current team layer (+/−/~ rules, settings changes) before confirming; "N of your rules are now in the team config — remove from mine?" checked by default (matched by id).
- [x] Re-import replaces the team layer whole; ids kept so disabled toggles carry over; vanished ids pruned.
- [x] Precedence: personal site → team site → personal global → team global for field rules and per override key.
- [x] List: team rows badged and locked (🔒, not draggable, read-only editor) with per-id disable (`disabledTeamRuleIds`) and "Duplicate to personal" (new id, opens the copy).
- [x] Settings: team `defaultLocale`/`safePhones` as defaults and `siteLocales` as seeds; personal wins; badges `mine`/`team`/`default`; popup reset clears only the personal entry.
- [x] Team page header: `Team: <name> · exported <date> · <hash>`, "Open source ↗" when `source` is set (opens a tab, no fetch), "may be outdated" after 30 days, "Remove team config" (clears layer, prunes toggles). Team chip in the rail.
- [x] Report: `team`/`mine` badge beside rule names; shadowed overrides name their layer; copied JSON includes `teamConfig: {name, exportedAt, hash} | null`.
