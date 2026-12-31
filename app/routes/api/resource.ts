import type { Database } from '~/db/client.ts';

import { apiResponse } from '@/lib/api-response.ts';
import { sources } from '~/db/schema.ts';
import { loadAuction, loadStats } from '~/queries/auction.ts';
import { loadChanges, PRICE_FIELDS, STOCK_FIELDS } from '~/queries/changes.ts';
import { buildPriceGuide } from '~/queries/price-guide.ts';
import { loadProducts } from '~/queries/products.ts';
import {
  currentTime,
  databaseOf,
  loadMarket,
  MARKET_DAYS,
} from '~/queries/shared.ts';

import type { Route } from './+types/resource';

const CHANGES = 500;

const RESOURCES: Record<
  string,
  (database: Database, now: number) => Promise<unknown>
> = {
  auction: loadAuction,
  changes: (database) =>
    loadChanges(database, {
      fields: [...PRICE_FIELDS, ...STOCK_FIELDS],
      limit: CHANGES,
    }),
  cloud: (database) => loadProducts(database, 'cloud'),
  dedicated: (database) => loadProducts(database, 'dedicated'),
  extras: (database) => loadProducts(database, 'addon'),
  market: (database, now) => loadStats(database, now, MARKET_DAYS, 'all'),
  'price-guide': async (database, now) =>
    buildPriceGuide(await loadMarket(database, now)),
  status: (database) =>
    database
      .select({
        failures: sources.failures,
        items: sources.items,
        lastOkAt: sources.lastOkAt,
        name: sources.name,
      })
      .from(sources),
};

export const loader = async ({ context, params }: Route.LoaderArgs) => {
  const load = Object.hasOwn(RESOURCES, params.resource)
    ? RESOURCES[params.resource]
    : undefined;

  if (load === undefined) {
    return apiResponse({ error: 'Unknown resource. See /api' }, 404);
  }

  const now = currentTime();

  return apiResponse({
    data: await load(databaseOf(context), now),
    generatedAt: now,
  });
};
