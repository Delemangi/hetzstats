import { bindings, defineConfig, triggers } from 'cf/config';

export default defineConfig({
  worker: {
    compatibilityDate: '2026-12-01',
    compatibilityFlags: ['nodejs_compat'],
    domains: ['hetzstats.com', 'www.hetzstats.com'],
    entrypoint: './workers/app.ts',
    env: {
      ARCHIVE: bindings.r2({ name: 'hetzstats-archive' }),
      DB: bindings.d1({
        id: '754379b6-b608-4ecb-8511-1e7ef81457a0',
        name: 'hetzstats',
      }),
      HCLOUD_TOKEN: bindings.secret(),
      VAPID_KEY: bindings.secret(),
    },
    name: 'hetzstats',
    observability: { enabled: true },
    triggers: [triggers.scheduled({ schedule: '* * * * *' })],
  },
});
