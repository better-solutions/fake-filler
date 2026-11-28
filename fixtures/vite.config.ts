import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

/**
 * Multi-page fixture app. One HTML entry per scenario, served once on
 * app.localhost (top pages) and other.localhost (cross-origin child frames).
 */
export const FIXTURE_PORT = 5199;

const root = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  root,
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
      },
    },
  },
});
