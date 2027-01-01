import type { SourceName } from './source-health.ts';

import { createDatabase } from '../db/client.ts';
import { sources } from '../db/schema.ts';
import { sendAlerts, sendStockAlerts } from '../push/alerts.ts';
import { storedKey } from '../push/web-push.ts';
import { fetchAuction } from '../sources/auction.ts';
import { fetchPricing, fetchServerTypes } from '../sources/cloud.ts';
import { fetchDedicated } from '../sources/dedicated.ts';
import { fetchTaxRates } from '../sources/tax.ts';
import { isPollDue, SCHEDULE } from './schedule.ts';
import { pollSource } from './source-health.ts';
import {
  storeAuction,
  storeAuctionStats,
  storeProducts,
  storeTaxRates,
} from './store.ts';

const MINUTE = 60;

const ARCHIVE_EVERY = 60;

const archive = async (
  bucket: R2Bucket,
  name: SourceName,
  now: number,
  raw: string,
) => {
  const [day = '', time = ''] = new Date(now * 1_000)
    .toISOString()
    .split('T', 2);
  const body = new Blob([raw])
    .stream()
    .pipeThrough(new CompressionStream('gzip'));

  // R2 needs a known length, so the compressed copy is buffered first.
  await bucket.put(
    `${name}/${day}/${time.slice(0, 5).replace(':', '')}.json.gz`,
    await new Response(body).arrayBuffer(),
    { httpMetadata: { contentType: 'application/gzip' } },
  );
};

// Runs whatever is due in this minute. `force` runs every source.
export const collect = async (env: Env, scheduledAt: number, force = false) => {
  const now = Math.floor(scheduledAt / 1_000);
  const minute = Math.floor(now / MINUTE);
  const database = createDatabase(env.DB);

  const known = await database
    .select({ lastOkAt: sources.lastOkAt, name: sources.name })
    .from(sources);
  const lastReads = new Map(
    known.map(({ lastOkAt, name }) => [name, lastOkAt]),
  );

  const isDue = (every: number) => force || minute % every === 0;

  const poll = async <T>(
    name: SourceName,
    fetch: () => Promise<{ items: T[]; raw: string }>,
    store: (items: T[]) => Promise<void>,
  ) => {
    const every = SCHEDULE[name];

    if (!force && !isPollDue(every, now, lastReads.get(name))) {
      return;
    }

    await pollSource(database, {
      fetch,
      interval: every * MINUTE,
      name,
      now,
      store: async (items, raw) => {
        await store(items);

        if (every >= ARCHIVE_EVERY || isDue(ARCHIVE_EVERY)) {
          // The archive is a safety copy; losing one must not fail the poll.
          try {
            await archive(env.ARCHIVE, name, now, raw);
          } catch (error) {
            console.error(`${name}: archive failed`, error);
          }
        }
      },
    });
  };

  await Promise.all([
    poll(
      'cloud',
      () => fetchServerTypes(env.HCLOUD_TOKEN, now),
      async (items) => {
        await storeProducts(database, 'cloud', items, now);

        const key = storedKey(env);

        if (key !== '') {
          // Alerts are an extra; a failure must not fail the poll.
          try {
            await sendStockAlerts(key, database, now);
          } catch (error) {
            console.error('cloud: alerts failed', error);
          }
        }
      },
    ),
    poll('auction', fetchAuction, async (items) => {
      const fresh = await storeAuction(database, items, now);

      const key = storedKey(env);

      if (key !== '' && fresh.length > 0) {
        // Alerts are an extra; a failure must not fail the poll.
        try {
          await sendAlerts(key, database, fresh, now);
        } catch (error) {
          console.error('auction: alerts failed', error);
        }
      }

      if (isDue(MINUTE)) {
        await storeAuctionStats(database, now);
      }
    }),
    poll('dedicated', fetchDedicated, (items) =>
      storeProducts(database, 'dedicated', items, now),
    ),
    poll(
      'addons',
      () => fetchPricing(env.HCLOUD_TOKEN),
      (items) => storeProducts(database, 'addon', items, now),
    ),
    poll('tax', fetchTaxRates, (items) => storeTaxRates(database, items)),
  ]);
};
