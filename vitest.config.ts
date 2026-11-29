import { svelte } from '@sveltejs/vite-plugin-svelte';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';
import { FIXTURE_DEFINE, FIXTURE_RESOLVE } from './fixtures/vite.config.ts';

type CoverageScope = 'node' | 'browser';

/**
 * Node and browser projects run as separate `pnpm check` steps, so each step
 * enforces the thresholds for the code it owns.
 */
const THRESHOLDS = {
  node: {
    include: [
      'src/generate/**/*.ts',
      'src/shared/**/*.ts',
      'src/engine/format/**/*.ts',
      'src/options/**/*.ts',
    ],
    exclude: [],
    min: 90,
  },
  browser: {
    include: ['src/engine/**/*.ts'],
    // The format step is pure and node-tested; it counts toward the node scope only.
    exclude: ['src/engine/format/**'],
    min: 75,
  },
} as const satisfies Record<
  CoverageScope,
  { include: readonly string[]; exclude: readonly string[]; min: number }
>;

const scope: CoverageScope = process.env.COVERAGE_SCOPE === 'browser' ? 'browser' : 'node';
const { include, exclude, min } = THRESHOLDS[scope];

export default defineConfig({
  test: {
    coverage: {
      provider: 'v8',
      include: [...include],
      exclude: ['**/*.test.ts', '**/*.browser.test.ts', '**/test-support.ts', ...exclude],
      thresholds: { lines: min, branches: min },
    },
    projects: [
      {
        test: {
          name: 'node',
          environment: 'node',
          include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
          exclude: ['src/**/*.browser.test.ts'],
        },
      },
      {
        plugins: [svelte()],
        resolve: FIXTURE_RESOLVE,
        define: FIXTURE_DEFINE,
        // Pre-bundle the fixture libraries up front: discovering them mid-run
        // makes Vite reload the page and load React twice.
        optimizeDeps: {
          include: [
            'react',
            'react-dom',
            'react-dom/client',
            'react/jsx-runtime',
            'react/jsx-dev-runtime',
            'react-hook-form',
            '@mui/material',
            'antd',
            'vue',
            'vuetify',
            'vuetify/components',
            'element-plus',
            '@angular/compiler',
            '@angular/core',
            '@angular/common',
            '@angular/forms',
            '@angular/platform-browser',
            '@mui/x-date-pickers',
            '@mui/x-date-pickers/AdapterDayjs',
            '@mui/x-date-pickers/LocalizationProvider',
            'react-datepicker',
            'jquery',
            'pikaday',
            'vanillajs-datepicker',
            'flatpickr',
            'react-select',
            'tom-select',
            'choices.js',
          ],
        },
        test: {
          name: 'browser',
          include: ['src/**/*.browser.test.ts'],
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            instances: [{ browser: 'chromium' }],
          },
        },
      },
    ],
  },
});
