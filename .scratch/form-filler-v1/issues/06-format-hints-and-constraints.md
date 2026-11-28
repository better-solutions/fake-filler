# 06 — Format hints + constraints

**What to build:** Each field receives the rendering the page expects — katakana vs hiragana, full vs half width, hyphens or not — and values that don't fit a field's constraints are shortened, clamped or truncated and reported as adjusted, never re-rolled. "Safe phone numbers" switches JA phones to safe ranges. Decisions: [Person record and constraints](../../form-filler/issues/10-person-record-and-constraints.md).

**Blocked by:** 04 — JA record + JA dictionary

**Status:** ready-for-agent

- [ ] Format-step order, first match wins: explicit label hint → `pattern` probe (render each candidate, keep first match; also digit width and hyphens) → script of the label word (ふりがな → hiragana; フリガナ/セイ/メイ → katakana) → default full-width katakana, half-width digits, hyphenated.
- [ ] Never re-roll: shorter rendering first (no hyphens, half-width, drop building/番地 suffix), else truncate to `maxlength` → `filled (adjusted: truncated)`.
- [ ] `min`/`max` on date/number clamped for that field only → adjusted.
- [ ] Password from the seed at `clamp(12, minlength, maxlength)` with all classes, ≤ 20 seeded attempts to meet `pattern`; confirm field gets the same value.
- [ ] Generic fields within `minlength`/`maxlength`; number/range in `[min, max]` respecting `step`; unmet `pattern` or `:invalid`/`aria-invalid` → `filled (invalid)`, no retry.
- [ ] Safe phone numbers setting (default off) makes JA phones `090-0000-XXXX` / `03-0000-XXXX`.
- [ ] Node tests for the format step (canonical value + hints + constraints → string + adjusted flag) meeting the 90% coverage threshold.
