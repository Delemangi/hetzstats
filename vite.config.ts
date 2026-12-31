import { cloudflare } from '@cloudflare/vite-plugin';
import { reactRouter } from '@react-router/dev/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

// Browser tests use a database of their own.
const statePath = process.env['STATE_PATH'];

export default defineConfig({
  plugins: [
    cloudflare({
      ...(statePath !== undefined && { persistState: { path: statePath } }),
      viteEnvironment: { name: 'ssr' },
    }),
    tailwindcss(),
    reactRouter(),
  ],
  resolve: { tsconfigPaths: true },
});
