# Japanese fake data sources

Type: research
Status: resolved
Blocked by: —
Parent: [map](../map.md)

## Question

What data sources/libraries can generate **internally consistent Japanese person records** — kanji name + matching furigana (katakana & hiragana), 〒postal code consistent with prefecture/city/town (+ kana address), phone (mobile/landline formats), email, birthdate — and English equivalents? Evaluate `@faker-js/faker` `ja` locale coverage (does it give kana readings? zip↔address consistency?), gimei-style name datasets, Japan Post KEN_ALL / UTF-8 zip data (size, license, update cadence), and bundle-size cost of shipping data in an extension. Note half-width/full-width conventions JP forms commonly validate.

## Answer

- Names: vendor gimei's `names.yml` (MIT). Every row is a matching kanji/hiragana/katakana/romaji tuple. Curated JSON subset is ~25 KB gz (full set 81 KB gz). The `gimei` npm package does not run in a browser (fs + js-yaml).
- Addresses: curated subset (~1–2k rows) of Japan Post `utf_ken_all.csv` (free redistribution, monthly updates). Zip, prefecture, city and town are tied together, with full-width katakana. Filter out placeholder town rows. Estimated 15–40 KB gz.
- faker `ja` has no kana readings, and its zip and city are random and unrelated. Use faker only for email, dates and English data (~170 KB gz for ja+en+base).
- Phone numbers come from our own generator following the MIC plan: mobile 0[6-9]0-XXXX-XXXX (11 digits), landline 10 digits with a per-prefecture area code. Offer hyphen, plain and +81 formats.
- Generator options must cover full-width/half-width katakana, hiragana, zip with or without hyphen, and full-width digits.

[findings](../research/japanese-fake-data-sources.md)
