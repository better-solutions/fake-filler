# Form Filler — Domain Glossary

- **Field** — one fillable control on the page: native input/textarea/select, or a UI-library widget.
- **Field type** — the semantic meaning of a field (e.g. `kanaFamily`, `zip`, `emailConfirm`). Chosen by the classifier from a fixed v1 taxonomy; anything that matches no type is **generic**.
- **Signal** — one piece of evidence used to classify a field. Strongest first: custom rule, `autocomplete`, input `type`, label text, name/id, placeholder.
- **Split group** — consecutive fields under one label that together hold one value (zip 3+4, phone 3 parts, 姓/名, Y/M/D selects). Each member has a **part** index.
- **Format hint** — a label cue about how to render a value (カタカナ/ひらがな, 全角/半角, ハイフンなし, date pattern). Classification records hints; the person record step decides whether to apply them.
- **Person record** — one internally consistent fake identity, generated once per fill and shared across all fields and frames (kana matches kanji, zip matches address).
- **Fill report** — per-fill result listing each field's type, `decidedBy` signal, and whether it was filled, generic, or failed.
- **Custom rule** — a user-defined override at the top of signal priority; how users extend the built-in dictionary. Comes in two kinds: field rule and record override.
- **Field rule** — a custom rule that matches fields on the page and either forces their field type or fills them with a value template.
- **Record override** — a custom rule that replaces one person-record value (e.g. email) for every fill, so all fields and frames that use it stay consistent. Matches no field.
- **Value template** — a string with placeholders (e.g. `me+{seed}@company.com`) that renders to a value; a fixed value is a template without placeholders.
- **Fill scope** — what one fill touches: page (all frames), form (closest `<form>`, else page), or field.
- **Same-person fill** — a fill that reuses the tab's last person record instead of generating a new one (single-field fills always do; page fills only when asked).
- **Canonical value** — the single stored form of a person-record value (full-width katakana, hyphenated zip/phone). Never re-rolled per field.
- **Format step** — the content-script pass that renders a canonical value for one field: script/width/hyphens, splitting into parts, combining with sibling-aware address lines, and fitting constraints.
- **Adjusted** — a fill-report outcome: the field was filled, but the value was truncated, clamped, or a fallback option was chosen to satisfy the page.
