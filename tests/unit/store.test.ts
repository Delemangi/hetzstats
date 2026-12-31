import { Miniflare } from 'miniflare';
import { readdirSync, readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createDatabase } from '~/db/client.ts';
import {
  auctionPrices,
  auctionServers,
  auctionStats,
  changes,
  offers,
  sourceGaps,
  sources,
} from '~/db/schema.ts';
import { pollSource } from '~/jobs/source-health.ts';
import {
  storeAuction,
  storeAuctionStats,
  storeProducts,
} from '~/jobs/store.ts';
import { auctionSchema, parseAuction } from '~/sources/auction.ts';
import { parseServerTypes, serverTypesSchema } from '~/sources/cloud.ts';

import auction from '../fixtures/auction.json' with { type: 'json' };
import serverTypes from '../fixtures/server-types.json' with { type: 'json' };

const NOW = 1_798_740_000;

describe('storage on a real D1', async () => {
  const miniflare = new Miniflare({
    workers: [
      {
        config: {
          compatibilityDate: '2026-12-01',
          env: { DB: { id: 'test', name: 'test', type: 'd1' } },
          manifest: {
            mainModule: 'index.js',
            modules: {
              'index.js': { contents: 'export default {}', type: 'esm' },
            },
          },
          name: 'test',
        },
      },
    ],
  });
  const d1 = await miniflare.getD1Database('DB');
  // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- Miniflare's stand-in
  const database = createDatabase(d1);

  beforeAll(async () => {
    const files = readdirSync('drizzle').filter((name) =>
      name.endsWith('.sql'),
    );

    for (const file of files) {
      // eslint-disable-next-line security/detect-non-literal-fs-filename -- our own migrations
      const statements = readFileSync(`drizzle/${file}`, 'utf8').split(
        '--> statement-breakpoint',
      );

      await d1.batch(statements.map((statement) => d1.prepare(statement)));
    }
  });

  afterAll(async () => {
    await miniflare.dispose();
  });

  it('stores cloud types once and then only changes', async () => {
    const types = parseServerTypes(serverTypesSchema.parse(serverTypes), NOW);

    await storeProducts(database, 'cloud', types, NOW);

    const initial = await database.$count(changes);

    await storeProducts(database, 'cloud', types, NOW + 60);

    expect(initial).toBeGreaterThan(0);
    await expect(database.$count(changes)).resolves.toBe(initial);

    const [first] = types;
    const [offer] = first?.offers ?? [];

    if (offer === undefined) {
      throw new Error('The fixture is empty');
    }

    offer.available = !(offer.available ?? false);
    await storeProducts(database, 'cloud', types, NOW + 120);

    await expect(database.$count(changes)).resolves.toBe(initial + 1);
    await expect(database.$count(offers)).resolves.toBeGreaterThan(5);
  });

  it('follows an auction server from arrival to departure', async () => {
    const servers = parseAuction(auctionSchema.parse(auction));

    await storeAuction(database, servers, NOW);
    await storeAuctionStats(database, NOW);

    const remaining = servers
      .slice(1)
      .map((server) => ({ ...server, price: server.price - 1 }));

    await storeAuction(database, remaining, NOW + 120);
    await storeAuction(database, remaining, NOW + 600);

    const rows = await database.select().from(auctionServers);

    expect(rows.filter(({ leftAt }) => leftAt !== null)).toEqual([
      expect.objectContaining({ id: servers[0]?.id, leftAt: NOW + 120 }),
    ]);
    await expect(database.$count(auctionPrices)).resolves.toBe(
      servers.length + remaining.length,
    );
    await expect(database.$count(auctionStats)).resolves.toBeGreaterThan(5);
  });

  it('records failures and gaps', async () => {
    const poll = (now: number, fetch: () => Promise<number[]>) =>
      pollSource(database, {
        fetch: async () => ({ items: await fetch(), raw: '' }),
        interval: 60,
        name: 'tax',
        now,
        store: () => Promise.resolve(),
      });

    await poll(NOW, () => Promise.resolve([1]));
    await poll(NOW + 60, () => Promise.reject(new Error('offline')));

    await expect(database.select().from(sources).get()).resolves.toMatchObject({
      failures: 1,
      lastError: 'offline',
      lastOkAt: NOW,
    });

    await poll(NOW + 600, () => Promise.resolve([1]));

    await expect(database.select().from(sourceGaps)).resolves.toEqual([
      { from: NOW, source: 'tax', to: NOW + 600 },
    ]);
  });
});
