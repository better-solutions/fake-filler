# 01 — Walking skeleton

**What to build:** A developer runs one command and gets the whole toolchain green. Pressing the "Fill page" shortcut on a plain HTML form fills its text inputs in the top frame with a placeholder value, and the popup shows a bare report of what was filled. This is the thinnest path through every layer that later tickets build on. Decisions: [Tech stack](../../form-filler/issues/08-tech-stack.md), [Testing strategy](../../form-filler/issues/13-testing-strategy.md), [Permissions and storage](../../form-filler/issues/12-permissions-and-storage.md).

**Blocked by:** None — can start immediately.

**Status:** ready-for-agent

- [ ] WXT MV3 project with Svelte 5 (runes) + Tailwind v4 popup and options entrypoints; pnpm single package; Node 24 pinned; `minimum_chrome_version: 116`.
- [ ] TS `strict` + `noUncheckedIndexedAccess` + `exactOptionalPropertyTypes`; typescript-eslint strict-type-checked forbidding `any`, type assertions (except `as const`) and non-null assertions; Prettier with svelte + tailwind plugins.
- [ ] Manifest: required `activeTab`, `scripting`, `contextMenus`, `storage`, `webNavigation`; `optional_host_permissions: ["<all_urls>"]`; no declared content scripts; "Fill page" command with a default key.
- [ ] Engine is an unlisted script injected on trigger via `executeScript` with `files` (ISOLATED world); messages crossing SW ↔ content ↔ popup are valibot-validated.
- [ ] Report for the tab stored in `storage.session` under the tab and shown in the popup.
- [ ] Multi-page Vite fixture app served on `app.localhost` / `other.localhost`; one plain-form fixture.
- [ ] Vitest node + browser mode (Playwright provider, Chromium) configured with coverage thresholds (90% generate/format/shared, 75% engine).
- [ ] `wxt build --mode e2e` declares `host_permissions` for `app.localhost` only and exposes an SW test hook (stripped from production) that calls the same handler as the command; one Playwright e2e test fills the plain form through it.
- [ ] `pnpm check` runs typecheck → lint → node → browser → e2e build → e2e and passes.
