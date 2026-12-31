import { defineConfig, devices } from '@playwright/test';

const PORT = 5_299;

export default defineConfig({
  forbidOnly: process.env['CI'] !== undefined,
  fullyParallel: true,
  projects: [
    { name: 'desktop', use: devices['Desktop Chrome'] },
    { name: 'phone', use: devices['Pixel 7'] },
  ],
  reporter: 'list',
  retries: process.env['CI'] === undefined ? 0 : 1,
  testDir: 'tests/e2e',
  use: { baseURL: `http://localhost:${PORT}`, trace: 'retain-on-failure' },
  webServer: {
    // Not `cf dev`: on Linux it outlives the tests and the run never ends.
    command: `npm run test:e2e:seed && npx react-router dev --port ${PORT}`,
    env: { HCLOUD_TOKEN: 'unused', STATE_PATH: '.cloudflare/e2e' },
    url: `http://localhost:${PORT}/robots.txt`,
  },
});
