# 14 — Options shell + personal field rules

**What to build:** A user opens the options page, creates a field rule (force a type, fill a value template, or skip) in the docked editor, sees validation errors and a rendered sample before saving, reorders their rules, and the next fill applies them with `decidedBy: rule` in the report. Rules can be copied and pasted as JSON. Decisions: [Custom rule shape](../../form-filler/issues/15-custom-rule-shape.md), [Options page](../../form-filler/issues/19-options-page.md) (layout: prototype variant C, branch `prototype/options-page`).

**Blocked by:** 02 — EN person record + classifier core; 07 — Settings storage + locale selection

**Status:** ready-for-agent

- [ ] Three-pane shell: left rail (All rules; placeholders for Sites, Team config, Settings, Granted origins, Tools), middle list, right docked editor ("Select a rule" when empty).
- [ ] List: Field rules tab; rows with name, matcher → action, enabled toggle; drag reorder within the tier; Paste rule and "+".
- [ ] Editor: name (blank → generated from matcher + action), matcher `selector`/`label`/`name` (≥1, all must hold; plain = contains after normalisation, `/…/` = case-insensitive regex), action Force type (+ `part`, applicable `format` options) / Value template / Skip; JA and EN rendered sample; Copy as JSON; Delete.
- [ ] Save-time validation with path-level errors: no condition, invalid regex, invalid selector, unknown placeholder, bad checkbox value.
- [ ] Closed placeholder set: `{seed}`, `{digits:N}`, `{date}`, `{given}`, `{family}`, `{givenKanji}`, `{familyKanji}`, `{givenKana}`, `{familyKana}` (kanji/kana render empty in EN).
- [ ] Engine: rules checked first in list order, first match wins, bypass the classifier; `type` rules go through the format step with `format` in the explicit-hint slot; `value` written literally (maxlength truncation reported, select/radio match value then text after NFKC, no match → `failed (rule: no option "X")`); `skip`; rule without `part` matching several fields forms a split group; JA-only `type` forces JA; fill-scope skips still apply; disabled rules ignored; a throwing selector reported once.
- [ ] Report shows rule name; copied JSON includes rule id. Pasted rule with a colliding id gets a new one.
- [ ] Rules stored in the personal layer, valibot-validated.
