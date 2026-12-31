import type { RouterContextProvider } from 'react-router';

import { and, asc, gt, isNull, or, sql } from 'drizzle-orm';

import type { MarketServer } from '../../app/lib/guidance.ts';
import type { Database } from '../db/client.ts';

import { cloudflareContext } from '../context.ts';
import { createDatabase } from '../db/client.ts';
import { auctionServers } from '../db/schema.ts';

export const DAY = 86_400;
export const MARKET_DAYS = 90;

export const databaseOf = (context: Readonly<RouterContextProvider>) =>
  createDatabase(context.get(cloudflareContext).env.DB);

export const currentTime = () => Math.floor(Date.now() / 1_000);

const MARKET_CACHE_SECONDS = 300;
let cachedMarket: null | { at: number; servers: MarketServer[] } = null;

// Every auction server of the last 90 days, kept in memory for 5 minutes.
export const loadMarket = async (
  database: Database,
  now: number,
): Promise<MarketServer[]> => {
  if (cachedMarket !== null && now - cachedMarket.at < MARKET_CACHE_SECONDS) {
    return cachedMarket.servers;
  }

  const servers = await database
    .select({
      configKey: auctionServers.configKey,
      cpu: auctionServers.cpu,
      cpuCount: auctionServers.cpuCount,
      cpuSlug: auctionServers.cpuSlug,
      drops: auctionServers.drops,
      firstPrice: auctionServers.firstPrice,
      firstSeen: auctionServers.firstSeen,
      gpu: auctionServers.gpu,
      hddGb: auctionServers.hddGb,
      id: auctionServers.id,
      // One that just disappeared counts as gone before that is confirmed.
      leftAt: sql<
        null | number
      >`coalesce(${auctionServers.leftAt}, ${auctionServers.missingSince})`,
      nvmeGb: auctionServers.nvmeGb,
      price: auctionServers.price,
      ramGb: auctionServers.ramGb,
      sataGb: auctionServers.sataGb,
    })
    .from(auctionServers)
    .where(
      or(
        isNull(auctionServers.leftAt),
        gt(auctionServers.leftAt, now - MARKET_DAYS * DAY),
      ),
    );

  // eslint-disable-next-line require-atomic-updates, unicorn/no-top-level-assignment-in-function -- a per-isolate cache; either result is fine
  cachedMarket = { at: now, servers };

  return servers;
};

// When the auction was first recorded, or `now` before the first poll.
export const loadTrackingStart = async (database: Database, now: number) => {
  const first = await database
    .select({ at: auctionServers.firstSeen })
    .from(auctionServers)
    .orderBy(asc(auctionServers.firstSeen))
    .limit(1)
    .get();

  return first?.at ?? now;
};

export const onOffer = and(
  isNull(auctionServers.leftAt),
  isNull(auctionServers.missingSince),
);
