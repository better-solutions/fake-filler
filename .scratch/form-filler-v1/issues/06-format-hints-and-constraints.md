# 06 — Format hints + constraints

**What to build:** Each field receives the rendering the page expects — katakana vs hiragana, full vs half width, hyphens or not — and values that don't fit a field's constraints are shortened, clamped or truncated and reported as adjusted, never re-rolled. "Safe phone numbers" switches JA phones to safe ranges. Decisions: [Person record and constraints](../../form-filler/issues/10-person-record-and-constraints.md).

**Blocked by:** 04 — JA record + JA dictionary

**Status:** done

- [x] Format-step order, first match wins: explicit label hint → `pattern` probe (render each candidate, keep first match; also digit width and hyphens) → script of the label word (ふりがな → hiragana; フリガナ/セイ/メイ → katakana) → default full-width katakana, half-width digits, hyphenated.
- [x] Never re-roll: shorter rendering first (no hyphens, half-width, drop building/番地 suffix), else truncate to `maxlength` → `filled (adjusted: truncated)`.
- [x] `min`/`max` on date/number clamped for that field only → adjusted.
- [x] Password from the seed at `clamp(12, minlength, maxlength)` with all classes, ≤ 20 seeded attempts to meet `pattern`; confirm field gets the same value.
- [x] Generic fields within `minlength`/`maxlength`; number/range in `[min, max]` respecting `step`; unmet `pattern` or `:invalid`/`aria-invalid` → `filled (invalid)`, no retry.
- [x] Safe phone numbers setting (default off) makes JA phones `090-0000-XXXX` / `03-0000-XXXX`.
- [x] Node tests for the format step (canonical value + hints + constraints → string + adjusted flag) meeting the 90% coverage threshold.

**Notes from implementation:**

- `formatField` (`src/engine/format/format.ts`) is the pure format step: canonical value (`valueFor`) → renderings → fit → clamp. Renderings depend on the value's shape: kana (script × width), digits (phone/zip: width × hyphens), JA text (width), or fixed. Explicit hints narrow the set. The label word's script (new `formatHints.labelScript`) and the defaults only order it, so a `pattern` probe can still pick a later rendering.
- Fitting: the first rendering that matches the pattern and fits, else the first that fits (reported invalid), else the shortest whole rendering truncated. Dropping hyphens or changing width is a rendering, not reported. Dropping the building or 番地 (address lines only) is reported `adjusted: shortened: …`.
- `min`/`max` (and `step`) clamp number and date controls for record values too; reasons combine (`truncated…; clamped…`).
- A new `invalid` outcome covers a missed `pattern`, and also the page marking the field `:invalid` / `aria-invalid` after the fill. `invalid` wins over `adjusted`.
- Password: `clamp(12, minlength, maxlength)`, with up to 20 attempts drawn from one seeded stream (the first is the old `passwordFrom`). A `type=password` confirm is classified `password`, so every later password/email field in the frame repeats the first one's value.
- Generic values (`genericValue`, which replaced `placeholder.ts`) respect `minlength`/`maxlength` and `[min, max]` on `step`.
- Safe phones: `fill-frame` message `options.safePhones`, `fillPage({ safePhones })` and the e2e test hook. Storage wiring is noted on ticket 07.
