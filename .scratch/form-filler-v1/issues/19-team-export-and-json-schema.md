# 19 — Team export + JSON Schema

**What to build:** A maintainer exports a config file containing any combination of the team layer, their own rules and their settings — for publishing to the team repo or as a personal backup — and anyone hand-editing that file gets editor autocomplete from a JSON Schema emitted by the build. Decisions: [Team config sharing](../../form-filler/issues/18-team-config-sharing.md).

**Blocked by:** 18 — Team config import + team layer

**Status:** ready-for-agent

- [ ] Export with checkboxes team layer / mine / settings and a name defaulting to the current team name.
- [ ] Output flattened in evaluation order (personal before team within each tier); `source` carried over; downloaded as a file.
- [ ] Only "mine" = backup/machine-move path; re-importing it round-trips.
- [ ] Build emits `form-filler.config.schema.json` from the valibot schemas via `@valibot/to-json-schema`.
- [ ] Round-trip test: export → import → identical effective rules and settings.
