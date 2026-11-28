# 05 — Split groups + option matching

**What to build:** Forms that split one value across several inputs (zip 3+4, 姓/名, 3-part phone, Y/M/D selects) are filled correctly from the single record value, selects for prefecture, country and gender pick the right option, and address lines don't duplicate parts that sibling fields already hold. Decisions: [Field classification](../../form-filler/issues/05-field-classification.md), [Person record and constraints](../../form-filler/issues/10-person-record-and-constraints.md).

**Blocked by:** 03 — Native controls on React/Vue/Angular; 04 — JA record + JA dictionary

**Status:** done

- [x] Split groups: consecutive inputs sharing one label container (row/fieldset/dd/td), parts by DOM order confirmed by `maxlength` (zip 3/4, phone 2-4/4/4) and Y/M/D option ranges.
- [x] Format step slices canonical values by part; Y/M/D matched by option value or text (1990年, 4月).
- [x] Phone type: label hint (携帯 → mobile; 自宅/固定 → landline), then part `maxlength`s, else mobile.
- [x] Sibling-aware address combining across every address-type field in the form (or page): each line gets only the parts no sibling takes.
- [x] Full name joins with a full-width space in JA, "Given Family" in EN.
- [x] Prefecture/country selects: option text, then value via built-in table (JIS 1–47, romaji); gender via synonym table, never その他; no match → random option reported `adjusted`.
- [x] Browser-mode tests per split shape and per option table; e2e on a JA fixture with split fields.

**Notes from implementation:**

- Detection (`src/engine/split.ts`) forms groups after classification. A run is consecutive text/select fields with no visible label of their own after the first (a hyphen, 〒 or 年/月/日 doesn't count), whose smallest common container holds no other field and isn't the form. The group's type is the lead's own type if it splits (zip, phone, fullName, kanaFull, romajiName, birthdate), else what the text before the container (th/dt) says. The container label's hints apply to the whole group (自宅 → landline).
- Shapes: zip 2 parts (`maxlength`, where set, 3/4; so a 5/4 ZIP+4 stays ungrouped), phone 3 parts (`maxlength` 2–5/1–4/4), names 2, Y/M/D 3. A part is `{index, of}` (reported `1/2`) or a date part. A name member that names itself (placeholder 姓, name `mei`) becomes `familyName`/`givenName` and the other member gets the rest. Y/M/D parts come from explicit parts, option ranges, the unit after the input, placeholder/name, or a 4-char `maxlength`; year last means M/D/Y.
- A grouped zip forces JA (`needsJa`), so the report can say "upgraded … because of zip". `classify-frame` now replies `{fields: [{fieldType, part?}]}`.
- Phone line: label hint (携帯/mobile/cell, 自宅/固定/home/landline) is a new `formatHints.phoneLine`. Split parts too short for 3/4/4 get the landline.
- Address: `valueFor` takes the field types of the form (or page). The street line takes every piece no sibling holds; in JA the city line does so when there is no street field. JA joins with no space and puts a full-width space before the building. EN line 1 reads `street, building, city, ST`.
- Option matching (`chooseByLabel`): want as text, want as value, synonym as text, synonym as value, the same number (`4` ↔ `04` ↔ `4月`), then `want` inside a label on word boundaries ("male" ⊄ "female"). Synonym tables are in `choiceFor` (prefecture: short name, JIS code 13/013/JP-13, romaji Tokyo/Tokyo-to; country: Japan/JP/JPN, USA/US…; gender: 男/M/1, 女/F/2). The gender fallback never picks その他/Other/回答しない.
- New outcome `adjusted`: any choice control whose wanted value matched no option, not only prefecture, country and gender. Previously this was `generic`. `generic` now means only "no record value".
- Fixed a pre-existing bug: HTML comments were read as nearby label text (`textOf`).
- Known limit: a 2-part zip with no `maxlength` is assumed to be 〒, so on an EN page it forces JA.
