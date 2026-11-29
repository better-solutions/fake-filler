/**
 * Manual drift check: do the adapters still work on the newest releases of the
 * libraries the fixtures load? Copies the repo into a temp directory, upgrades
 * only the fixture libraries there to their latest versions (majors
 * included), then runs browser-mode tests and e2e. The working copy and its
 * lockfile are never touched.
 *
 *   pnpm test:latest          # temp copy is deleted afterwards
 *   pnpm test:latest --keep   # keep it to investigate a failure
 *
 * Not part of `pnpm check`: it needs the network and its results drift.
 */
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';

/** The packages only the fixtures load: what a real page might ship newer. */
const FIXTURE_LIBRARIES = [
  '@angular/common',
  '@angular/compiler',
  '@angular/core',
  '@angular/forms',
  '@angular/platform-browser',
  '@emotion/react',
  '@emotion/styled',
  '@mui/material',
  '@mui/x-date-pickers',
  'antd',
  'bootstrap-datepicker',
  'choices.js',
  'dayjs',
  'element-plus',
  'flatpickr',
  'jquery',
  'jquery-ui',
  'pikaday',
  'react',
  'react-datepicker',
  'react-dom',
  'react-hook-form',
  'react-select',
  'rxjs',
  'select2',
  'tom-select',
  'vanillajs-datepicker',
  'vue',
  'vuetify',
] as const;

/** Build output and caches are rebuilt in the copy. */
const SKIPPED = new Set([
  'node_modules',
  '.output',
  '.wxt',
  '.vitest',
  'coverage',
  'test-results',
  'playwright-report',
]);

const root = join(import.meta.dirname, '..');

function run(cwd: string, command: string, args: readonly string[]): void {
  console.log(`\n$ ${command} ${args.join(' ')}`);
  execFileSync(command, args, { cwd, stdio: 'inherit' });
}

function versions(dir: string): Record<string, string> {
  const pkg: unknown = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  if (typeof pkg !== 'object' || pkg === null || !('devDependencies' in pkg)) return {};
  const deps = pkg.devDependencies;
  if (typeof deps !== 'object' || deps === null) return {};
  return Object.fromEntries(
    Object.entries(deps).filter(
      (entry): entry is [string, string] =>
        typeof entry[1] === 'string' && FIXTURE_LIBRARIES.some((lib) => lib === entry[0]),
    ),
  );
}

function main(): void {
  const keep = process.argv.includes('--keep');
  const copy = mkdtempSync(join(tmpdir(), 'fake-filler-latest-'));
  console.log(`Temp copy: ${copy}`);
  cpSync(root, copy, {
    recursive: true,
    filter: (src) =>
      !relative(root, src)
        .split(sep)
        .some((part) => SKIPPED.has(part)),
  });

  let failed = false;
  try {
    run(copy, 'pnpm', ['install']);
    run(copy, 'pnpm', ['update', '--latest', ...FIXTURE_LIBRARIES]);
    const before = versions(root);
    const after = versions(copy);
    console.log('\nFixture libraries (pinned → latest):');
    for (const [name, range] of Object.entries(after)) {
      const marker = before[name] === range ? ' ' : '*';
      console.log(`${marker} ${name.padEnd(28)} ${before[name] ?? '-'} → ${range}`);
    }
    run(copy, 'pnpm', ['test:browser']);
    run(copy, 'pnpm', ['build:e2e']);
    run(copy, 'pnpm', ['e2e']);
    console.log('\nDrift check passed on the latest fixture libraries.');
  } catch {
    failed = true;
    console.error('\nDrift check failed: see the output above.');
  } finally {
    if (keep || failed) console.log(`Kept the temp copy: ${copy}`);
    else rmSync(copy, { recursive: true, force: true });
  }
  process.exitCode = failed ? 1 : 0;
}

main();
