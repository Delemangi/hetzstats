import { and, asc, desc, eq, gte } from 'drizzle-orm';

import type { DailyLow, Guidance } from '../../app/lib/guidance.ts';
import type { Database } from '../db/client.ts';

import {
  guide,
  guideFromDays,
  standingLows,
  stoodLong,
  toTrend,
} from '../../app/lib/guidance.ts';
import { alternativeFinder, isBargain } from '../../app/lib/timing.ts';
import { auctionPrices, auctionServers, auctionStats } from '../db/schema.ts';
import { loadConfigLows, loadDailyLows } from './daily.ts';
import { DAY, loadMarket, loadTrackingStart, onOffer } from './shared.ts';

export type AuctionServer = typeof auctionServers.$inferSelect;
export type JudgedServer = AuctionServer & {
  guidance: Guidance | null;
  // False when it was already on offer when recording began.
  isAgeKnown: boolean;
  isBargain: boolean;
  // Price of the cheapest comparable server.
  nextPrice: null | number;
  // What this configuration cost at least on each of the last 30 days among
  // servers that stayed, oldest first. The same figures the verdict uses.
  trend: Array<null | number>;
  // The cheapest identical server on offer for less, which explains a price
  // above usual better than a percentage does.
  twin: null | { id: number; price: number };
};

const judgeWith = (
  market: Parameters<typeof guide>[1],
  trackingSince: number,
  now: number,
  daily: Map<string, DailyLow[]>,
) => {
  const alternativeTo = alternativeFinder(market);
  const ofConfig = Map.groupBy(market, ({ configKey }) => configKey);

  return (server: AuctionServer): JudgedServer => {
    const nextPrice = alternativeTo(server, now);
    const lows = daily.get(server.configKey) ?? [];
    // Where no other server had this configuration, its daily lows are its
    // own price, and it would only ever be compared with itself.
    const peers = ofConfig.get(server.configKey) ?? [];
    const hasOthers = peers.some(
      (peer) => peer.id !== server.id && stoodLong(peer),
    );

    const standing = standingLows(peers, lows, now);
    const guidance = guideFromDays(
      server.price,
      hasOthers ? standing : [],
      guide(server, market, trackingSince),
    );

    return {
      ...server,
      guidance,
      isAgeKnown: server.firstSeen > trackingSince,
      // Cheaper than what is left on offer is no bargain unless it is also
      // a good price for servers like it.
      isBargain:
        isBargain(server.price, nextPrice) &&
        (guidance === null || guidance.verdict === 'good'),
      nextPrice,
      trend: toTrend(standing, server.price, now),
      twin:
        server.leftAt === null
          ? (peers
              .filter(
                (peer) => peer.leftAt === null && peer.price < server.price,
              )
              .map(({ id, price }) => ({ id, price }))
              .toSorted((a, b) => a.price - b.price || a.id - b.id)
              .at(0) ?? null)
          : null,
    };
  };
};

export const loadAuction = async (
  database: Database,
  now: number,
): Promise<JudgedServer[]> => {
  const [servers, market, trackingSince, daily] = await Promise.all([
    database
      .select()
      .from(auctionServers)
      .where(onOffer)
      .orderBy(asc(auctionServers.price), asc(auctionServers.id)),
    loadMarket(database, now),
    loadTrackingStart(database, now),
    loadDailyLows(database, now),
  ]);

  return servers.map(judgeWith(market, trackingSince, now, daily));
};

export const loadAuctionServer = async (
  database: Database,
  id: number,
  now: number,
) => {
  const [server, prices, all] = await Promise.all([
    database
      .select()
      .from(auctionServers)
      .where(eq(auctionServers.id, id))
      .get(),
    database
      .select({ at: auctionPrices.at, value: auctionPrices.price })
      .from(auctionPrices)
      .where(eq(auctionPrices.serverId, id))
      .orderBy(asc(auctionPrices.at)),
    loadAuction(database, now),
  ]);

  if (server === undefined) {
    return null;
  }

  const [market, trackingSince, lows] = await Promise.all([
    loadMarket(database, now),
    loadTrackingStart(database, now),
    loadConfigLows(database, server.configKey, now),
  ]);

  return {
    lows,
    prices,
    server: judgeWith(
      market,
      trackingSince,
      server.leftAt ?? now,
      new Map([[server.configKey, lows]]),
    )(server),
    similar: all
      .filter(
        (other) =>
          other.id !== id &&
          (other.cpuSlug === server.cpuSlug ||
            (other.ramGb >= server.ramGb && other.price <= server.price)),
      )
      .slice(0, 6),
    since: trackingSince,
  };
};

export type StatRow = typeof auctionStats.$inferSelect;

export const loadStats = (
  database: Database,
  now: number,
  days: number,
  dimension: string,
  key?: string,
) =>
  database
    .select()
    .from(auctionStats)
    .where(
      and(
        eq(auctionStats.dimension, dimension),
        key === undefined ? undefined : eq(auctionStats.key, key),
        gte(auctionStats.hour, now - days * DAY),
      ),
    )
    .orderBy(asc(auctionStats.hour));

// Servers that left the auction, newest first.
export const loadExits = (database: Database, since: number, limit: number) =>
  database
    .select()
    .from(auctionServers)
    .where(gte(auctionServers.leftAt, since))
    .orderBy(desc(auctionServers.leftAt))
    .limit(limit);
