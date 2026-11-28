# Person record and constraints

Type: grilling
Status: resolved
Assignee: Si Thu Hpyo
Blocked by: 04, 05
Parent: [map](../map.md)

## Question

How is data generated for one fill? Settle: one coherent **person record** per fill shared across all fields/frames (name ↔ kana ↔ email local-part, zip ↔ address); how kana script (katakana vs hiragana) and width (full/half) are chosen per field (label hints like 「全角カナ」「半角」); and how generators respect field constraints (`maxlength`, `minlength`, `pattern`, `min`/`max`, `type`) including splitting/combining fields (zip as 3+4, phone as 3 parts).

Also settle (from [Japanese fake data sources](04-japanese-fake-data-sources.md)): generated phone numbers may hit real subscribers (MIC defines no fictional range) — accept, or use a reserved-looking pattern?; romaji style for email local-parts (gimei "Satou" vs Hepburn "Sato").

## Answer

Resolved 2026-11-28 (grilling).

- **Record generation:** the service worker builds the whole record once per fill (not lazily) and sends it to every frame. It holds **canonical values only**: full-width katakana, hyphenated zip and phone. All per-field rendering happens in the content-script **format step**.
- **Record contents:**
  - Name: kanji family/given from gimei, which also fixes gender, plus hiragana, katakana and romaji. In EN: faker first/last, with no kana fields.
  - Gender: from the name, never a third value.
  - Birthdate: age 20–65; age is derived from it.
  - Email and username: derived from the romaji name.
  - Phone: one mobile and one landline; the landline area code matches the prefecture.
  - Address: one Japan Post row (zip, prefecture, city, town, with kana), a generated 番地 and an optional building line.
  - Company: name, kana, department, title, from a small vendored pattern list.
  - Password: stored as a **seed**.
  - Record seed: kept for reproducibility.
  - Free text: generated at fill time, outside the record.
- **Kana script and width:** the first matching rule wins.
  1. Explicit label hint (全角カナ / 半角カナ / ひらがな / ハイフンなし).
  2. `pattern` probe: render each candidate and keep the first that matches. The same applies to digit width and hyphens.
  3. Script of the label word: 「ふりがな」 gives hiragana; 「フリガナ」 or セイ/メイ gives katakana.
  4. Default: full-width katakana, half-width digits, hyphenated.
  - No retry if the page marks the value invalid afterwards (`:invalid` / `aria-invalid`); report `filled (invalid)`.
- **Constraints:**
  - Record values are never re-rolled. If one doesn't fit, use a shorter rendering (no hyphens, half-width, drop building or 番地 suffix). If it still doesn't fit, truncate to `maxlength` and report `filled (adjusted: truncated)`.
  - `min`/`max` on date and number fields: clamp the value for that field only and report it as adjusted.
  - Password: generated from the seed at length `clamp(12, minlength, maxlength)` with all character classes, and at most 20 seeded attempts to match `pattern`. A confirm field gets the same value.
  - Generic fields: generated within `minlength`/`maxlength`; number/range values in `[min, max]` respecting `step`. No regex-driven generation; report `filled (invalid)` when `pattern` isn't met.
- **Split and combined fields:**
  - Split groups slice the canonical value by part: zip 3/4, 姓/名, and Y/M/D matched to options by value or text (1990年, 4月).
  - Phone type: label hint first (携帯 gives mobile; 自宅/固定 gives landline), then the parts' `maxlength`s (3/4/4 gives mobile), otherwise mobile.
  - Combined fields depend on their siblings. The format step looks at every address-type field in the form (or page). Each address line gets only the parts no sibling takes, so the prefecture goes into 住所 only when there is no 都道府県 field.
  - Full name joins with a full-width space in JA, and "Given Family" in EN.
  - Prefecture and country selects match option text, then value via a built-in table (JIS 1–47, romaji). If nothing matches, pick a random option and report adjusted.
  - Gender options match a synonym table (男/男性/male/M/1, 女/女性/female/F/2). その他 is never chosen. If nothing matches, pick a random option and report adjusted.
- **Phone safety:**
  - JA: realistic numbers by default. A **"Safe phone numbers"** setting (default off) switches to `090-0000-XXXX` / `03-0000-XXXX`.
  - EN: always uses the NANP fictional range `555-0100`–`555-0199`.
- **Romaji and email:**
  - Romaji is passport Hepburn without long vowels (ou→o, uu→u): `yuta.sato`.
  - Email: `{given}.{family}{2 digits}@example.jp` (JA) or `@example.com` (EN). Email-confirm gets the same value.
  - Username: `{given}{family-initial}{2–3 digits}`.
  - Real mail delivery (plus-address or catch-all) is left to custom rules.
- **EN record:** faker `en_US`, with a ZIP that matches the state, and country "United States". Prefecture fields don't apply (a JA-only field forces JA anyway).
- **Seed:** each record's seed is shown in the fill report. Re-filling from a pasted seed is a possible later feature.
