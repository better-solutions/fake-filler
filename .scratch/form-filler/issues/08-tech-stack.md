# Tech stack

Type: grilling
Status: resolved
Assignee: Si Thu Hpyo
Blocked by: —
Parent: [map](../map.md)

## Question

What is v1 built with? Settle: extension framework/build (WXT vs Plasmo vs CRXJS/Vite vs hand-rolled), TypeScript strictness, options/popup UI framework (Svelte? React? vanilla) with Tailwind per the user's standing rules, fake-data library choice slot (pending research), and test tooling (Vitest + Playwright loading the unpacked extension).

## Resolution

- **Build:** WXT (Vite, MV3). Engine = unlisted scripts injected via `executeScript` (`allFrames`, ISOLATED); MAIN-world script slot reserved.
- **UI:** Svelte 5 (runes) + Tailwind v4 for popup/options. Engine is framework-free TS.
- **TypeScript:** `strict` + `noUncheckedIndexedAccess` + `exactOptionalPropertyTypes`. typescript-eslint `strict-type-checked` with `no-explicit-any`, `consistent-type-assertions: never` (`as const` ok), `no-non-null-assertion`. DOM narrowing via `instanceof` against the element's own `ownerDocument.defaultView` (cross-frame safe).
- **Runtime validation:** valibot at every boundary — messages, storage reads, imported config, build-time data.
- **Fake data:** `fakerEN` only (email/dates/English) + vendored gimei + Japan Post subset + own phone generator, in one seedable `generate` module (shared PRNG) running **only in the service worker**. Vendored YAML/CSV → typed JSON at build time (validated by valibot); no runtime parsing, no network.
- **Tests:** Vitest (Node) for pure logic; Vitest browser mode (Playwright provider, Chromium) for classifier + fill engine — no jsdom/happy-dom; Playwright e2e with the unpacked build (`launchPersistentContext` + `--load-extension`, new headless), fills triggered via the service worker, popup opened by URL.
- **Housekeeping:** pnpm; single package (`entrypoints/`, `src/engine`, `src/generate`, `src/shared`, `data/`); Prettier + svelte + tailwind plugins; ESLint flat config + eslint-plugin-svelte; Node 24 (`.nvmrc`, `packageManager`); `minimum_chrome_version: 116`.
