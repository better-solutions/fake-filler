# Locale selection

Type: grilling
Status: resolved
Assignee: Si Thu Hpyo
Blocked by: —
Parent: [map](../map.md)

## Question

How is **JA vs EN data** chosen for a given fill? Options: global toggle; per-site setting remembered by origin; auto-detect from `<html lang>` / label script; per-fill override via shortcut or context menu. What happens on mixed pages (English labels but JA-required kana fields)? Default when undetectable?

## Answer

Resolved 2026-11-28 (grilling).

- **Scope:** one locale per fill, applied to the whole person record (and to generic text fills).
- **JA upgrade:** any JA-only field type in any frame (kana, JA prefecture select, 〒 split zip) forces JA. It beats any explicit EN choice; the fill report records "upgraded from X because of <fieldType>".
- **Precedence:** per-site setting > global default. No auto-detect.
- **Per-fill override** ("Fill JA" / "Fill EN") is sticky: it writes the per-site setting, then fills. Entry points are decided in [Trigger UX and fill scope](07-trigger-ux-and-fill-scope.md).
- **Global default:** EN, changeable in options.
- **Per-site key:** exact origin (scheme + host + port). Wildcard patterns are deferred to custom rules / per-site profiles.
- **Visibility:** popup shows the current origin's locale with a reset; options lists saved origins (edit/remove).
- **Frames:** the top-level tab origin is used for lookup and saving. Pipeline order: classify all frames → resolve locale (incl. upgrade) → generate record → fill.
