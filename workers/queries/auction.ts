import { and, asc, desc, eq, gte } from 'drizzle-orm';

import type { Guidance } from '../../app/lib/guidance.ts';
import type { Database } from '../db/client.ts';

import { guide } from '../../app/lib/guidance.ts';
import { alternativeFinder, isBargain } from '../../app/lib/timing.ts';
import { auctionPrices, auctionServers, auctionStats } from '../db/schema.ts';
import { DAY, loadMarket, loadTrackingStart, onOffer } from './shared.ts';

export type AuctionServer = typeof auctionServers.$inferSelect;
export type JudgedServer = AuctionServer & {
  guidance: Guidance | null;
  // False when it was already on offer when recording began.
  isAgeKnown: boolean;
  isBargain: boolean;
  // Price of the cheapest other server at least as large.
  nextPrice: null | number;
};

const judgeWith = (
  market: Parameters<typeof guide>[1],
  trackingSince: number,
  now: number,
) => {
  const alternativeTo = alternativeFinder(market);

  return (server: AuctionServer): JudgedServer => {
    const nextPrice = alternativeTo(server, now);

    return {
      ...server,
      guidance: guide(server, market, trackingSince),
      isAgeKnown: server.firstSeen > trackingSince,
      isBargain: isBargain(server.price, nextPrice),
      nextPrice,
    };
  };
};

export const loadAuction = async (
  database: Database,
  now: number,
): Promise<JudgedServer[]> => {
  const [servers, market, trackingSince] = await Promise.all([
    database
      .select()
      .from(auctionServers)
      .where(onOffer)
      .orderBy(asc(auctionServers.price), asc(auctionServers.id)),
    loadMarket(database, now),
    loadTrackingStart(database, now),
  ]);

  return servers.map(judgeWith(market, trackingSince, now));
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

  const [market, trackingSince] = await Promise.all([
    loadMarket(database, now),
    loadTrackingStart(database, now),
  ]);

  return {
    prices,
    server: judgeWith(market, trackingSince, server.leftAt ?? now)(server),
    similar: all
      .filter(
        (other) =>
          other.id !== id &&
          (other.cpuSlug === server.cpuSlug ||
            (other.ramGb >= server.ramGb && other.price <= server.price)),
      )
      .slice(0, 6),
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
