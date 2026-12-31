import { and, asc, eq, gte, inArray } from 'drizzle-orm';

import type { DailyLow } from '../../app/lib/guidance.ts';
import type { Database } from '../db/client.ts';

import { auctionDaily, auctionServers } from '../db/schema.ts';
import { DAY, MARKET_DAYS, onOffer } from './shared.ts';

const CACHE_SECONDS = 300;
let cached: null | { at: number; lows: Map<string, DailyLow[]> } = null;

// Daily lowest prices of every configuration on offer, oldest first, kept in
// memory for 5 minutes.
export const loadDailyLows = async (database: Database, now: number) => {
  if (cached !== null && now - cached.at < CACHE_SECONDS) {
    return cached.lows;
  }

  const rows = await database
    .select({
      configKey: auctionDaily.configKey,
      day: auctionDaily.day,
      lowest: auctionDaily.lowest,
    })
    .from(auctionDaily)
    .where(
      and(
        gte(auctionDaily.day, now - MARKET_DAYS * DAY),
        inArray(
          auctionDaily.configKey,
          database
            .selectDistinct({ key: auctionServers.configKey })
            .from(auctionServers)
            .where(onOffer),
        ),
      ),
    )
    .orderBy(asc(auctionDaily.day));
  const lows = Map.groupBy(rows, ({ configKey }) => configKey);

  // eslint-disable-next-line require-atomic-updates, unicorn/no-top-level-assignment-in-function -- a per-isolate cache; either result is fine
  cached = { at: now, lows };

  return lows;
};

export const loadConfigLows = (
  database: Database,
  configKey: string,
  now: number,
): Promise<DailyLow[]> =>
  database
    .select({ day: auctionDaily.day, lowest: auctionDaily.lowest })
    .from(auctionDaily)
    .where(
      and(
        eq(auctionDaily.configKey, configKey),
        gte(auctionDaily.day, now - MARKET_DAYS * DAY),
      ),
    )
    .orderBy(asc(auctionDaily.day));
