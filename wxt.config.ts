import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';
import { writeJaData } from './scripts/ja-data/convert';
import { COMMANDS } from './src/shared/actions';
import { configJsonSchema, SCHEMA_FILE } from './src/shared/config-schema';

/** Host the e2e fixture server answers on; other.localhost stays unpermitted on purpose. */
const E2E_HOST_PERMISSIONS = ['http://app.localhost/*'];

export default defineConfig({
  modules: ['@wxt-dev/module-svelte'],
  imports: false,
  hooks: {
    // The JA dataset is converted from the vendored subsets in data/ja/ on every build.
    'build:before': () => {
      writeJaData();
    },
    // JSON Schema for hand-editing team config files, from the import's valibot schemas.
    'build:publicAssets': (_wxt, files) => {
      files.push({ relativeDest: SCHEMA_FILE, contents: configJsonSchema() });
    },
  },
  vite: () => ({ plugins: [tailwindcss()] }),
  manifest: ({ mode }) => ({
    name: 'Fake Filler',
    description: 'Fills web forms with consistent fake Japanese or English data.',
    minimum_chrome_version: '116',
    permissions: ['activeTab', 'scripting', 'contextMenus', 'storage', 'webNavigation'],
    optional_host_permissions: ['<all_urls>'],
    ...(mode === 'e2e' ? { host_permissions: E2E_HOST_PERMISSIONS } : {}),
    commands: {
      [COMMANDS.fillPage]: {
        suggested_key: { default: 'Alt+Shift+F' },
        description: 'Fill page',
      },
      // Unbound: users pick their own keys in chrome://extensions/shortcuts.
      [COMMANDS.fillPageSamePerson]: { description: 'Fill page (same person)' },
      [COMMANDS.fillPageAsJa]: { description: 'Fill page as JA' },
      [COMMANDS.fillPageAsEn]: { description: 'Fill page as EN' },
    },
  }),
});
