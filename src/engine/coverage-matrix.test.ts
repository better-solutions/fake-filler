import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ADAPTERS } from './widgets/adapters';

/**
 * Every UI library v1 covers (UI-library adapter coverage), with the drivers
 * that fill it, the fixture that mounts it and the package that fixture must
 * load. Libraries without an adapter of their own are filled by
 * `generic-aria`.
 */
interface CoveredLibrary {
  library: string;
  drivers: readonly string[];
  fixture: string;
  pkg: string;
}

const MATRIX: readonly CoveredLibrary[] = [
  {
    library: 'MUI 9',
    drivers: ['mui-select', 'mui-autocomplete'],
    fixture: 'fixtures/libraries/react-widgets.tsx',
    pkg: '@mui/material',
  },
  {
    library: 'MUI X date pickers',
    drivers: ['mui-date'],
    fixture: 'fixtures/libraries/react-dates.tsx',
    pkg: '@mui/x-date-pickers',
  },
  {
    library: 'Ant Design 6',
    drivers: ['antd-select'],
    fixture: 'fixtures/libraries/react-widgets.tsx',
    pkg: 'antd',
  },
  {
    library: 'Ant Design 6 dates',
    drivers: ['antd-date'],
    fixture: 'fixtures/libraries/react-dates.tsx',
    pkg: 'antd',
  },
  {
    library: 'Vuetify 4',
    drivers: ['vuetify-select'],
    fixture: 'fixtures/libraries/vue-widgets.ts',
    pkg: 'vuetify',
  },
  {
    library: 'Vuetify 4 dates',
    drivers: ['vuetify-date'],
    fixture: 'fixtures/libraries/vue-dates.ts',
    pkg: 'vuetify',
  },
  {
    library: 'Element Plus 2',
    drivers: ['element-select'],
    fixture: 'fixtures/libraries/vue-widgets.ts',
    pkg: 'element-plus',
  },
  {
    library: 'Element Plus 2 dates',
    drivers: ['element-date'],
    fixture: 'fixtures/libraries/vue-dates.ts',
    pkg: 'element-plus',
  },
  {
    library: 'Select2',
    drivers: ['select2'],
    fixture: 'fixtures/libraries/select-libraries.ts',
    pkg: 'select2',
  },
  {
    library: 'Tom Select',
    drivers: ['tom-select'],
    fixture: 'fixtures/libraries/select-libraries.ts',
    pkg: 'tom-select',
  },
  {
    library: 'Choices.js',
    drivers: ['choices'],
    fixture: 'fixtures/libraries/select-libraries.ts',
    pkg: 'choices.js',
  },
  {
    library: 'react-select',
    drivers: ['generic-aria'],
    fixture: 'fixtures/libraries/react-select.tsx',
    pkg: 'react-select',
  },
  {
    library: 'react-datepicker',
    drivers: ['react-datepicker'],
    fixture: 'fixtures/libraries/react-dates.tsx',
    pkg: 'react-datepicker',
  },
  {
    library: 'jQuery UI Datepicker',
    drivers: ['jquery-ui-datepicker'],
    fixture: 'fixtures/libraries/date-pickers.ts',
    pkg: 'jquery-ui',
  },
  {
    library: 'bootstrap-datepicker',
    drivers: ['bootstrap-datepicker'],
    fixture: 'fixtures/libraries/date-pickers.ts',
    pkg: 'bootstrap-datepicker',
  },
  {
    library: 'Pikaday',
    drivers: ['pikaday'],
    fixture: 'fixtures/libraries/date-pickers.ts',
    pkg: 'pikaday',
  },
  {
    library: 'vanillajs-datepicker',
    drivers: ['vanillajs-datepicker'],
    fixture: 'fixtures/libraries/date-pickers.ts',
    pkg: 'vanillajs-datepicker',
  },
  {
    library: 'flatpickr',
    drivers: ['flatpickr'],
    fixture: 'fixtures/libraries/date-pickers.ts',
    pkg: 'flatpickr',
  },
];

const ROOT = join(import.meta.dirname, '..', '..');

function filesUnder(dir: string, test: (name: string) => boolean): string[] {
  return readdirSync(join(ROOT, dir), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(ROOT.length + 1))
    .filter((path) => test(path.slice(dir.length + 1)));
}

/** Browser-mode fill tests and e2e specs, by path, with their source. */
const FILL_TESTS: ReadonlyMap<string, string> = new Map(
  [
    ...filesUnder('src', (name) => name.endsWith('.browser.test.ts')),
    ...filesUnder('tests/e2e', (name) => name.endsWith('.spec.ts')),
  ].map((path) => [path, readFileSync(join(ROOT, path), 'utf8')]),
);

/** A test uses a fixture when it imports its module or loads a page that does. */
function usesFixture(source: string, fixture: string): boolean {
  const module = basename(fixture, extname(fixture));
  if (source.includes(`/libraries/${module}'`)) return true;
  const pages = filesUnder('fixtures', (name) => name.endsWith('.ts') && !name.includes('/'));
  return pages.some(
    (page) =>
      readFileSync(join(ROOT, page), 'utf8').includes(`/libraries/${module}'`) &&
      source.includes(`${basename(page, '.ts')}.html`),
  );
}

describe('UI-library coverage matrix', () => {
  it.each(ADAPTERS.map((adapter) => adapter.id))('lists registry adapter %s', (id) => {
    expect(MATRIX.flatMap((row) => row.drivers)).toContain(id);
  });

  describe.each(MATRIX)('$library', ({ drivers, fixture, pkg }) => {
    it('has a fixture that loads the library', () => {
      expect(existsSync(join(ROOT, fixture)), fixture).toBe(true);
      const source = readFileSync(join(ROOT, fixture), 'utf8');
      expect(source).toMatch(new RegExp(`from '${pkg}[/']|import\\('${pkg}[/']`));
    });

    it.each(drivers)('has a fill test asserting driver %s on that fixture', (driver) => {
      const tests = [...FILL_TESTS].filter(
        ([, source]) => usesFixture(source, fixture) && source.includes(`'${driver}'`),
      );
      expect(tests.map(([path]) => path)).not.toEqual([]);
    });
  });
});
