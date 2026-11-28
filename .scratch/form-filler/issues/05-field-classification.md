# Field classification

Type: grilling
Status: resolved
Blocked by: —
Parent: [map](../map.md)

## Question

How does the extension decide **what a field is** (the semantic field type)? Settle: the v1 field-type taxonomy (e.g. full name / family / given / kana family / kana given / email / phone / zip / prefecture / city / address line / company / birthdate / password …); which signals are used and in what priority (`autocomplete` attr, `type`, name/id, `<label>`/aria-label, placeholder, nearby text); JA + EN keyword dictionaries (氏名, フリガナ, セイ/メイ, 郵便番号, 都道府県 …); and fallback when nothing matches (random text respecting constraints vs skip).

## Answer

Resolved 2026-11-28 (grilling).

- **Taxonomy (v1):** every field type is a `FieldType`.
  - **Name + kana:** full name, family, given; kana full, family, given (氏名, 姓/名, フリガナ/セイ/メイ); romaji name.
  - **Contact + account:** email, email-confirm, phone (whole or split), username, password, password-confirm.
  - **Address:** zip (whole or 3+4), prefecture, city, town/street, building, address-kana, country.
  - **Personal + org + misc:** birthdate (whole or Y/M/D), age, gender, company, company-kana, department, job title, URL, free text.
  - **Payment:** not in v1.
- **Signal priority (strongest first):** user custom rule > `autocomplete` > input `type` > label text (`<label>`, aria-label/labelledby, nearby text, table cell to the left) > name/id > placeholder. The first signal that yields a type wins; no weighted scoring.
- **Split fields:** consecutive inputs that share one label container (row/fieldset/dd/td) form a **split group**. Parts are assigned by DOM order and confirmed by `maxlength` (zip 3/4; phone 2-4/4/4) and the option ranges of Y/M/D selects.
- **No match:** fill generically by input type within the field's constraints (locale text for text/textarea, a random option for select), and flag it as `generic` in the fill report.
- **Dictionary:** one merged JA+EN built-in dictionary, applied regardless of locale. Label text is normalised first: NFKC, lowercase, strip 必須/任意/required/*/※/brackets. The most specific entry matches first (会社名フリガナ > 会社名 > 名; メール(確認) > メール). Short tokens (姓/名/sei/mei) match only a whole label or a whole id segment. Users extend the dictionary via custom rules; the built-in dictionary is not editable.
- **Classifier output per field:** `{ fieldType, part?, formatHints, decidedBy }`. Format hints come from the label: カタカナ/ひらがな, 全角/半角, ハイフンなし, date pattern. Whether to honour hints is decided in [Person record and constraints](10-person-record-and-constraints.md). `decidedBy` is shown in the fill report for debugging.
