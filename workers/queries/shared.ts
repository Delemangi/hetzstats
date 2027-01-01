import type { RouterContextProvider } from 'react-router';

import { and, asc, gt, isNull, or, sql } from 'drizzle-orm';

import type { MarketRow } from '../../app/lib/expect.ts';
import type { Database } from '../db/client.ts';

import { cloudflareContext } from '../context.ts';
import { createDatabase } from '../db/client.ts';
import { auctionServers } from '../db/schema.ts';

export const DAY = 86_400;
export const MARKET_DAYS = 90;
// What a usual price is taken from.
export const GUIDE_DAYS = 30;

export const databaseOf = (context: Readonly<RouterContextProvider>) =>
  createDatabase(context.get(cloudflareContext).env.DB);

export const currentTime = () => Math.floor(Date.now() / 1_000);

const MARKET_CACHE_SECONDS = 300;
let cachedMarket: null | { at: number; servers: MarketRow[] } = null;

// Every auction server of the last 30 days, kept in memory for 5 minutes.
// Older ones say little about today's prices, which drift over a quarter.
export const loadMarket = async (
  database: Database,
  now: number,
): Promise<MarketRow[]> => {
  if (cachedMarket !== null && now - cachedMarket.at < MARKET_CACHE_SECONDS) {
    return cachedMarket.servers;
  }

  const servers = await database
    .select({
      configKey: auctionServers.configKey,
      cpu: auctionServers.cpu,
      cpuCount: auctionServers.cpuCount,
      cpuSlug: auctionServers.cpuSlug,
      driveCount: sql<number>`json_array_length(${auctionServers.hdd}) + json_array_length(${auctionServers.nvme}) + json_array_length(${auctionServers.sata})`,
      drops: auctionServers.drops,
      ecc: auctionServers.ecc,
      firstPrice: auctionServers.firstPrice,
      firstSeen: auctionServers.firstSeen,
      gpu: auctionServers.gpu,
      hddGb: auctionServers.hddGb,
      id: auctionServers.id,
      // One that just disappeared counts as gone before that is confirmed.
      leftAt: sql<
        null | number
      >`coalesce(${auctionServers.leftAt}, ${auctionServers.missingSince})`,
      location: auctionServers.location,
      nvmeGb: auctionServers.nvmeGb,
      price: auctionServers.price,
      ramGb: auctionServers.ramGb,
      sataGb: auctionServers.sataGb,
    })
    .from(auctionServers)
    .where(
      or(
        isNull(auctionServers.leftAt),
        gt(auctionServers.leftAt, now - GUIDE_DAYS * DAY),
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

// When listings began to be timed to the minute. History from before that
// only knows the day a server appeared, which says nothing about the hour
// or about listings that were gone within minutes.
export const loadPreciseStart = async (database: Database, now: number) => {
  const first = await database
    .select({ at: sql<null | number>`min(${auctionServers.firstSeen})` })
    .from(auctionServers)
    .where(sql`${auctionServers.firstSeen} % ${DAY} != 0`)
    .get();

  return first?.at ?? now;
};

export const onOffer = and(
  isNull(auctionServers.leftAt),
  isNull(auctionServers.missingSince),
);
