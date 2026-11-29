import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

/**
 * Multi-page fixture app. One HTML entry per scenario, served once on
 * app.localhost (top pages) and other.localhost (cross-origin child frames).
 */
export const FIXTURE_PORT = 5199;

const root = fileURLToPath(new URL('.', import.meta.url));

/**
 * Resolve/define settings every consumer of the fixtures needs (this server
 * and Vitest browser mode): Vue fixtures use in-DOM string templates, so they
 * need the build that ships the template compiler.
 */
export const FIXTURE_RESOLVE = {
  alias: { vue: 'vue/dist/vue.esm-bundler.js' },
} as const;
export const FIXTURE_DEFINE = {
  __VUE_OPTIONS_API__: 'true',
  __VUE_PROD_DEVTOOLS__: 'false',
  __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false',
} as const;

export default defineConfig({
  root,
  resolve: FIXTURE_RESOLVE,
  define: FIXTURE_DEFINE,
  server: {
    port: FIXTURE_PORT,
    strictPort: true,
    allowedHosts: ['app.localhost', 'other.localhost'],
  },
  build: {
    rolldownOptions: {
      input: {
        index: `${root}index.html`,
        'plain-form': `${root}plain-form.html`,
        'en-signup': `${root}en-signup.html`,
        'ja-signup': `${root}ja-signup.html`,
        'ja-split': `${root}ja-split.html`,
        scopes: `${root}scopes.html`,
        frames: `${root}frames.html`,
        'frame-same': `${root}frame-same.html`,
        'frame-other': `${root}frame-other.html`,
        'frame-sandboxed': `${root}frame-sandboxed.html`,
        'react-form': `${root}react-form.html`,
        'vue-form': `${root}vue-form.html`,
        'angular-form': `${root}angular-form.html`,
        'react-widgets': `${root}react-widgets.html`,
        'vue-widgets': `${root}vue-widgets.html`,
        'date-widgets': `${root}date-widgets.html`,
        'select-libraries': `${root}select-libraries.html`,
      },
    },
  },
});
