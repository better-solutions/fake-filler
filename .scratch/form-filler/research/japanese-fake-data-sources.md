# Japanese fake data sources: research findings

Ticket: [04 Japanese fake data sources](../issues/04-japanese-fake-data-sources.md). Researched 2026-11-28 against primary sources (package tarballs pulled from npm, source files fetched from GitHub, official Japan Post / MIC / Digital Agency pages).

## Recommendation

Build a **small JA dataset bundled with the extension** from two primary sources, and use `@faker-js/faker` only for the parts it does well:

1. **Names (kanji + hiragana + katakana + romaji): vendor gimei's `names.yml`** (MIT, willnet/gimei). Every row is a `[kanji, hiragana, katakana, romaji]` tuple, so the readings always match the kanji. Convert it to compact JSON at build time. **Do not depend on the `gimei` npm package**: it reads YAML with `fs` at runtime, so it does not run in a browser.
   - Full set: 2,537 male, 10,702 female and 500 family names. As kanji + katakana + romaji JSON it is **423 KB raw / 81 KB gzip**. Hiragana is not stored; it is derived from katakana.
   - Curated subset of 1,000 male, 1,000 female and 500 family names: **81 KB raw / 25 KB gzip**.
2. **Addresses (〒 + prefecture/city/town in kanji + kana): build a curated subset of Japan Post `utf_ken_all.csv`** (the UTF-8 file with one record per line). Japan Post does not claim copyright and allows free redistribution. Each row already links postal code ↔ prefecture ↔ city ↔ town, in kanji and full-width katakana. A build script should:
   - drop rows whose town is a placeholder: `以下に掲載がない場合`, `…一円`, `…の次に番地がくる場合`, anything with parentheses `（…）`, and `地割` rows;
   - sample about 20–50 clean rows per prefecture (roughly 1,000–2,000 rows);
   - store `[zip7, cityIdx, townKanji, townKatakana, hasChome]`, plus small prefecture and city tables (kanji, katakana, romaji).

   My estimate is **about 50–100 KB raw and 15–40 KB gzip** for 1,000–2,000 rows; the method is in the size section below. Shipping the full ~120k rows (1.94 MB compressed from Japan Post) is unnecessary for a fake-data filler.
   - Only add `N丁目` when the row's 丁目 flag (column 13) is 1; otherwise use `N番地N` / `N-N-N`.
   - English addresses: romanize the prefecture and city names from `KEN_ALL_ROME` (Japan Post, about yearly). Simplest is to curate romaji for the 47 prefectures plus the sampled cities only.
3. **Phone numbers: write our own small generator** following the MIC numbering plan:
   - mobile: `0[789]0-XXXX-XXXX` (11 digits);
   - landline: 10 digits in total (`0` + area code + local exchange = 5 digits after the 0, + 4-digit subscriber number). Pick the area code from a hand-made table of about 47 entries (one per prefecture capital: 03 Tokyo, 06 Osaka, 011 Sapporo, 092 Fukuoka …), so the phone number also matches the address's prefecture;
   - offer three formats: hyphenated, plain digits, and `+81` (drop the leading 0).

   faker's `ja` phone formats are not tied to any region, and its mobile formats have no hyphens.
4. **Email, birthdate, company and English person data: `@faker-js/faker`** (MIT). Use `fakerJA` / `fakerEN_US` for emails (faker `ja` free-email domains include `yahoo.co.jp`, `docomo.ne.jp` and others), dates and lorem text. Build the email local part from the romaji name to keep the record consistent. Its locale chunks cost about 19 KB (`ja`) + 114 KB (`en`) + 39 KB (`base`) gzipped. Do **not** use faker `ja` for names or addresses:
   - names have no readings;
   - city names are made up from patterns;
   - the postcode is a random `###-####` unrelated to the prefecture.
5. **Kana conversions in code, not data.** Katakana → hiragana is a fixed code-point shift (−0x60 over U+30A1–U+30F6). Full-width ↔ half-width katakana needs a small mapping table, because dakuten split into two half-width characters (`ガ` → `ｶﾞ`). Both are a few dozen lines with no dependency. A kanji → kana library (kuroshiro, wanakana) is not needed because every reading comes from data.

**Size budget:** curated names (~25 KB gz) + curated addresses (~15–40 KB gz) + faker `ja`+`en`+`base` (~170 KB gz) comes to **about 250 KB gzip**. Load it in the service worker or lazily, not into every content script, so the cost does not grow with the number of frames.

## Per-source evaluation

| Source | What it covers | Internally consistent? | License | Size |
|---|---|---|---|---|
| `@faker-js/faker` 10.6.0, `ja` locale ([src/locales/ja](https://github.com/faker-js/faker/tree/next/src/locales/ja)) | ~277 first names and ~498 last names, **kanji only, no readings**. Some first names are bare kana (`さくら`, `キミ`). 47 prefectures (`state`). City is a pattern (`{prefix}{lastName}{市/区/町/村}`). Street `N丁目N番N号`. Postcode `###-####`. Phones: `human` formats `0#-####-####` etc.; `mobile` `0[6-9]0########` with no hyphens; international `+81#########`. Free-email domains. | **No.** No kana readings. Prefecture, city and postcode are chosen independently. `zipCode({state})` needs `postcode_by_state`, which `ja` does not define, so it throws ([docs](https://fakerjs.dev/api/location#zipcode)). City names are invented. | MIT | npm unpacked 2.9 MB. Locale chunks: `ja` 49 KB / **19 KB gz**, `en` 281 KB / 114 KB gz, `base` 125 KB / 39 KB gz. `fakerJA` chains `[ja, en, base]`. |
| gimei (Ruby) [willnet/gimei](https://github.com/willnet/gimei) v1.7.0, `lib/data/names.yml` (704 KB) + `addresses.yml` (300 KB) | Names: `[kanji, hiragana, katakana, romaji]`, split male/female + family names. Addresses: separate prefecture (47), city (1,895) and town (1,134) lists, each with 4 forms. **No postal codes.** | **Names: yes**, each reading belongs to its kanji. **Addresses: no.** [`address.rb`](https://github.com/willnet/gimei/blob/main/lib/gimei/address.rb) samples prefecture, city and town independently; the README's own example is `岡山県大島郡大和村` (大和村 is in Kagoshima). Romaji uses long-vowel spelling (`Satou`, `Hokkaidou`), not the passport style (`Sato`). | MIT ([LICENSE.txt](https://github.com/willnet/gimei/blob/main/LICENSE.txt), © 2012 willnet) | names.yml **97 KB gz**. addresses.yml 83 KB gz (not worth shipping). |
| `gimei` npm 2.0.1 ([stdxfs/node-gimei](https://github.com/stdxfs/node-gimei)) | Port of the Ruby gem with the same data (names.yml 688 KB, slightly behind upstream's 704 KB). | Same as the Ruby gem; addresses are inconsistent too ([lib/address.ts](https://github.com/stdxfs/node-gimei)). `phoneHome()` only returns `070/080-XXXX-XXXX`. | MIT | npm unpacked 1.0 MB. **Not browser-usable**: CommonJS, `fs.readFileSync` + js-yaml at load time, `Math.random` (cannot be seeded), many `any` types. |
| Japan Post `utf_ken_all.csv` ([utf-zip.html](https://www.post.japanpost.jp/zipcode/dl/utf-zip.html), [utf-readme.html](https://www.post.japanpost.jp/zipcode/dl/utf-readme.html)) | About 120k records (`12万件`). Per row: JIS municipality code, old 5-digit zip, 7-digit zip, prefecture/city/town in **full-width katakana** and kanji, and flags (one town with several zips, 小字 numbering, **has 丁目**, one zip covering several towns, update, reason). One record per line, UTF-8 without BOM, CRLF line endings. | **Yes.** It is the authoritative zip ↔ prefecture ↔ city ↔ town mapping, with kana. **No hiragana and no romaji** (hiragana is derived in code). Placeholder town rows must be filtered out (see Recommendation). Kanji outside JIS X 0208 are written in hiragana. | "郵便番号データに限っては日本郵便株式会社は著作権を主張しません。自由に配布していただいて結構です。" (Japan Post does not claim copyright; free redistribution) ([utf-readme](https://www.post.japanpost.jp/zipcode/dl/utf-readme.html)) | Zip download **1.94 MB**. Updated **monthly** (add/delete diff files `utf_add_YYMM` / `utf_del_YYMM`; latest update 2026-10-30). Curated subset ≈ 15–40 KB gz (estimate). |
| Japan Post legacy `KEN_ALL.CSV` ([download.html](https://www.post.japanpost.jp/zipcode/download.html)) | Same content, but kana is **half-width**, the file is Shift_JIS, and long town names are split across several records. | Same as above. | Same as above. | Use the UTF-8 file instead. |
| Japan Post `KEN_ALL_ROME` ([roman-zip.html](https://www.post.japanpost.jp/zipcode/dl/roman-zip.html)) | Uppercase romaji for prefecture/city/town (e.g. `HOKKAIDO`). | Consistent, but updated only **about once a year** (`年1回程度`, latest 2026-11-09), so it can lag the monthly UTF-8 data. | Same as above. | Zip download 1,706,353 bytes. |
| `jp-zipcode-lookup` 0.3.5 (example derived package) | zip7 → town kanji; city kanji + half-width kana. **No town kana.** | Zip ↔ city yes; no kana for towns. | MIT | Unpacked 3.15 MB (zip7.json 2.8 MB / 852 KB gz). Not suitable; cited only for the size reference: 117,032 zip7 keys. |
| Digital Agency Address Base Registry ([base_registry_address](https://www.digital.go.jp/policies/base_registry_address), [terms](https://www.digital.go.jp/policies/base_registry_address_tos)) | Official 町字 (town/district) master data and a geocoder. | Authoritative for town names, but it is a geocoding dataset; I did not confirm whether it includes postal codes. A CSV format change was announced on 2026-11-13. | Has its own terms of use (not reviewed in detail). | Large. **Not needed for v1**: KEN_ALL already provides zip + kana. |
| MIC telephone numbering ([tel_number/index](https://www.soumu.go.jp/main_sosiki/joho_tsusin/top/tel_number/index.html), [Q&A](https://www.soumu.go.jp/main_sosiki/joho_tsusin/top/tel_number/q_and_a.html), [area codes](https://www.soumu.go.jp/main_sosiki/joho_tsusin/top/tel_number/shigai_list.html)) | Fixed line `0 ABCDE FGHJ` = 10 digits; area code 1–4 digits + local exchange 1–4 digits = 5 digits together (examples: Tokyo 3, Osaka 6, Yokohama 45, Kyoto 75, Asahikawa 166). Voice mobile `060/070/080/090 CDE FGHJK` = 11 digits (C ≠ 0). IP phone `050 CDEF GHJK`. Data/M2M `020`. Freephone `0120` (10 digits) and `0800` (11 digits). The +81 form drops the leading 0. | Rules only, no data to ship. The area-code list (as of 2026-03-01) is a PDF/DOC; hand-pick one code per prefecture. | Government publication. | 0 (rules in code). |

## Japanese form conventions to support

These come from the data sources above and common JP form practice. The format variants should be **generator options**, not fixed outputs, because each site validates differently.

- **Furigana fields:** usually labeled `フリガナ` / `ふりがな` / `カナ` / `セイ` / `メイ`. `フリガナ` / `カナ` normally expects **full-width katakana**; `ふりがな` expects **hiragana**. Some legacy systems (banking, payroll) require **half-width katakana** (`ｾｲ ﾒｲ`), which is the same encoding as the old KEN_ALL. Support all three outputs from one katakana source string.
- **Name split:** forms usually split 姓/名 (family/given) and セイ/メイ. Full-name fields use a full-width space (`山田　太郎`) or a half-width space; both are common. English order is usually `Given Family` (`Taro Yamada`), sometimes family name first in uppercase (`YAMADA Taro`).
- **Postal code:** 7 digits, written `123-4567` or `1234567`, sometimes split into two inputs (3 + 4). The `〒` mark is a label, not part of the value. Some older forms ask for full-width digits (`１２３－４５６７`); half-width is the norm today.
- **Address split:** most often 都道府県 (often a `<select>` of the 47 prefectures in JIS code order), 市区町村, 町域・番地, then 建物名・部屋番号. Some forms combine city and town. The 丁目/番地 part is written `1丁目2番3号`, `1-2-3`, or full-width `１－２－３`. Kana address fields (rarer) take full-width katakana.
- **Phone:** hyphenated (`03-1234-5678`, `090-1234-5678`) or digits only. Sometimes split into three inputs. Many validators reject `+81`. Hyphen placement depends on area-code length, so a regex like `0\d{1,4}-\d{1,4}-\d{4}` is common.
- **Digits:** some forms convert full-width digits on blur, others reject them. Default to half-width ASCII digits and offer full-width as an option.
- **Birthdate:** often three `<select>`s (year, month, day) and sometimes a Japanese era name (令和/平成/昭和) selector. Generate a Gregorian date and convert to era in code if needed.

## Size method and measurements

- Packages: `npm pack` tarballs (`@faker-js/faker` 10.6.0, `gimei` 2.0.1, `jp-zipcode-lookup` 0.3.5), measured with `gzip -9`.
- gimei names JSON: parsed `names.yml` and kept `[kanji, katakana, romaji]`.
- Curated-address estimate:
  - The Japan Post zip files returned **HTTP 404 from this environment**, even though the HTML pages loaded, so I could not download them.
  - I used jp-zipcode-lookup's 117k zip → town kanji (115,206 clean rows; average town name 3.4 characters) and **synthetic katakana of 1.7 × the kanji length**. That gave 1,000 rows ≈ 51 KB raw / 13 KB gz and 2,000 rows ≈ 100 KB / 24 KB gz.
  - Synthetic kana compresses unrealistically well, so the gzip size was doubled to get the 15–40 KB range. **This needs re-measuring on the real CSV** in the build script.

## Open risks

1. **Japan Post download blocked from some networks.** Both zip URLs returned 404 here while the pages served fine (possibly bot or region filtering). Commit the generated subset JSON to the repo, and make the build script a manual refresh step, not a CI step.
2. **The curated zip size is an estimate** (see method above).
3. **Placeholder and composite town rows.** If the KEN_ALL filter misses some, the form gets odd values like `（次のビルを除く）`. Add unit tests for the filter.
4. **Romaji style.** gimei uses long-vowel romaji (`Satou`), while forms often expect passport Hepburn (`Sato`). Decide the convention; a small normalizer (`ou`/`oo` → `o`, `uu` → `u`) can cover both.
5. **Phone numbers may be real.** MIC defines no fictional range in the pages I reviewed, so generated numbers can belong to real people. QA must not call or SMS them. The same applies to real zip + town combinations, but those are public, non-personal data.
6. **Name/sex weighting.** gimei has about 4× more female than male first names, so sample by sex first, then by name.
7. **Rare kanji.** gimei includes uncommon given-name kanji (`阿愛`, `麗逢`). A form limited to JIS X 0208 could reject them. Curating the subset toward common names reduces this.
8. **Data drift.** KEN_ALL changes monthly, but for fake data a yearly refresh is enough. Record the source date in the generated file.
