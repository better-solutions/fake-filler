import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';
import { writeJaData } from './scripts/ja-data/convert';
import { FILL_PAGE_COMMAND } from './src/background/commands';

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
      [FILL_PAGE_COMMAND]: {
        suggested_key: { default: 'Alt+Shift+F' },
        description: 'Fill page',
      },
    },
  }),
});
