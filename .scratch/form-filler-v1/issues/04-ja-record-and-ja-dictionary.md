# 04 — JA record + JA dictionary

**What to build:** Filling a Japanese signup form produces one consistent Japanese identity — kana matches kanji, 〒 matches prefecture/city, phone follows the MIC plan — and a JA-only field anywhere forces the JA locale, which the report explains. Decisions: [Japanese fake data sources](../../form-filler/issues/04-japanese-fake-data-sources.md), [Person record and constraints](../../form-filler/issues/10-person-record-and-constraints.md), [Field classification](../../form-filler/issues/05-field-classification.md), [Locale selection](../../form-filler/issues/06-locale-selection.md).

**Blocked by:** 02 — EN person record + classifier core

**Status:** ready-for-agent

- [ ] Vendored gimei name subset and curated Japan Post subset (placeholder town rows filtered) converted at build time to typed JSON, validated by valibot; licences noted.
- [ ] JA record: kanji/hiragana/katakana/romaji names (gender from name), Japan Post address row + generated 番地 + optional building, mobile and landline (area code matches prefecture), passport-Hepburn romaji without long vowels, email `@example.jp`, username, company name/kana/department/title, password seed. Canonical values: full-width katakana, hyphenated zip/phone.
- [ ] Merged JA+EN dictionary applied regardless of locale; label normalisation (NFKC, lowercase, strip 必須/任意/required/*/※/brackets); most-specific entry first (会社名フリガナ > 会社名 > 名; メール(確認) > メール).
- [ ] Locale resolution for one fill: global default EN; any JA-only field type forces JA and the report records "upgraded from X because of <fieldType>".
- [ ] Node: 1,000-seed invariant sweep (kana↔kanji, zip↔prefecture/city, phone fits MIC plan or 555-01XX, email is Hepburn of the name, schema passes); JA snapshots.
- [ ] E2E: JA signup fixture filled with a consistent identity.
