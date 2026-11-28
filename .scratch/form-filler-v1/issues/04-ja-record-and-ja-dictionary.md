# 04 — JA record + JA dictionary

**What to build:** Filling a Japanese signup form produces one consistent Japanese identity — kana matches kanji, 〒 matches prefecture/city, phone follows the MIC plan — and a JA-only field anywhere forces the JA locale, which the report explains. Decisions: [Japanese fake data sources](../../form-filler/issues/04-japanese-fake-data-sources.md), [Person record and constraints](../../form-filler/issues/10-person-record-and-constraints.md), [Field classification](../../form-filler/issues/05-field-classification.md), [Locale selection](../../form-filler/issues/06-locale-selection.md).

**Blocked by:** 02 — EN person record + classifier core

**Status:** done

- [x] Vendored gimei name subset and curated Japan Post subset (placeholder town rows filtered) converted at build time to typed JSON, validated by valibot; licences noted.
- [x] JA record: kanji/hiragana/katakana/romaji names (gender from name), Japan Post address row + generated 番地 + optional building, mobile and landline (area code matches prefecture), passport-Hepburn romaji without long vowels, email `@example.jp`, username, company name/kana/department/title, password seed. Canonical values: full-width katakana, hyphenated zip/phone.
- [x] Merged JA+EN dictionary applied regardless of locale; label normalisation (NFKC, lowercase, strip 必須/任意/required/*/※/brackets); most-specific entry first (会社名フリガナ > 会社名 > 名; メール(確認) > メール).
- [x] Locale resolution for one fill: global default EN; any JA-only field type forces JA and the report records "upgraded from X because of <fieldType>".
- [x] Node: 1,000-seed invariant sweep (kana↔kanji, zip↔prefecture/city, phone fits MIC plan or 555-01XX, email is Hepburn of the name, schema passes); JA snapshots.
- [x] E2E: JA signup fixture filled with a consistent identity.

**Notes from implementation:**

- Japan Post's zip downloads return 404 from this network (as the research warned). The CSV came from a verbatim copy in github.com/numb86/ken-all (October 2026 data); `data/ja/sources.json` records this. The subsets live in `data/ja/` and are committed. `pnpm data:ja:curate <names.yml> <utf_ken_all.csv> …` re-cuts them, `wxt build` (`build:before` hook) converts them to `src/generate/ja/data/*.json`, and a node test fails if that JSON is stale. Size: names ~15 KB gz, addresses ~48 KB gz (40 towns × 47 prefectures).
- Romaji is computed from the katakana (`src/shared/kana.ts`), not taken from gimei's romaji column. The rules are passport Hepburn: ou/oo/uu → o/u, m before b/m/p, っち → tch. Without word boundaries the ウ rule is a heuristic: a ウ before エ/オ or after ツ is kept (イノウエ → inoue, マツウラ → matsuura); ショウエイ comes out shouei.
- JA-only field types: kana ×3, `addressKana`, `companyKana`, `prefecture`, and also `romajiName`, which the decision doesn't list. `state` and `zip` are not JA-only. The 〒 split-zip trigger is waiting on split groups (05).
- Pipeline: the SW injects the engine, sends `classify-frame`, resolves the locale (request is always `DEFAULT_LOCALE` = EN until 07), generates, then sends `fill-frame`. The report carries `locale: {locale, upgrade?}`, and the popup shows a one-line locale summary (08 will extend it).
- The format step returns canonical JA values. Its only hint so far: explicit ひらがな → hiragana. 「ふりがな」 → hiragana, width, hyphens and constraints belong to 06. JA gender renders as 男性/女性; the synonym table is in 05. JA generic text is `テスト`.
- Literal U+3000 trips `no-irregular-whitespace` in templates, regexes and comments, so code uses `FULL_WIDTH_SPACE`.
