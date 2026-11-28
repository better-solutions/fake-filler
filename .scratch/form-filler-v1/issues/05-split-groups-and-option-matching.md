# 05 — Split groups + option matching

**What to build:** Forms that split one value across several inputs (zip 3+4, 姓/名, 3-part phone, Y/M/D selects) are filled correctly from the single record value, selects for prefecture, country and gender pick the right option, and address lines don't duplicate parts that sibling fields already hold. Decisions: [Field classification](../../form-filler/issues/05-field-classification.md), [Person record and constraints](../../form-filler/issues/10-person-record-and-constraints.md).

**Blocked by:** 03 — Native controls on React/Vue/Angular; 04 — JA record + JA dictionary

**Status:** ready-for-agent

- [ ] Split groups: consecutive inputs sharing one label container (row/fieldset/dd/td), parts by DOM order confirmed by `maxlength` (zip 3/4, phone 2-4/4/4) and Y/M/D option ranges.
- [ ] Format step slices canonical values by part; Y/M/D matched by option value or text (1990年, 4月).
- [ ] Phone type: label hint (携帯 → mobile; 自宅/固定 → landline), then part `maxlength`s, else mobile.
- [ ] Sibling-aware address combining across every address-type field in the form (or page): each line gets only the parts no sibling takes.
- [ ] Full name joins with a full-width space in JA, "Given Family" in EN.
- [ ] Prefecture/country selects: option text, then value via built-in table (JIS 1–47, romaji); gender via synonym table, never その他; no match → random option reported `adjusted`.
- [ ] Browser-mode tests per split shape and per option table; e2e on a JA fixture with split fields.
