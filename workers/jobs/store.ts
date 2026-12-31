import { and, eq, inArray, isNull, sql } from 'drizzle-orm';

import type { Database } from '../db/client.ts';
import type {
  AuctionListing,
  ParsedProduct,
  ProductKind,
} from '../sources/types.ts';

import { chunkRows, runBatch } from '../db/client.ts';
import {
  auctionDaily,
  auctionPrices,
  auctionServers,
  auctionStats,
  changes,
  offers,
  products,
  taxRates,
} from '../db/schema.ts';
import { aggregateAuction } from './auction-stats.ts';
import { dailyLows, diffAuction } from './diff-auction.ts';
import { diffOffers } from './diff-offers.ts';

const ID_CHUNK = 90;

const chunkIds = (ids: number[]) =>
  Array.from({ length: Math.ceil(ids.length / ID_CHUNK) }, (_, index) =>
    ids.slice(index * ID_CHUNK, (index + 1) * ID_CHUNK),
  );

export const storeProducts = async (
  database: Database,
  kind: ProductKind,
  polled: ParsedProduct[],
  now: number,
) => {
  const [storedProducts, storedOffers] = await Promise.all([
    database.select().from(products).where(eq(products.kind, kind)),
    database
      .select()
      .from(offers)
      .where(
        inArray(
          offers.productId,
          database
            .select({ id: products.id })
            .from(products)
            .where(eq(products.kind, kind)),
        ),
      ),
  ]);
  const diff = diffOffers(
    { offers: storedOffers, products: storedProducts },
    polled,
    now,
  );

  await runBatch(database, [
    ...diff.products.map((row) =>
      database
        .insert(products)
        .values(row)
        .onConflictDoUpdate({ set: row, target: products.id }),
    ),
    ...diff.offers.map((row) =>
      database
        .insert(offers)
        .values(row)
        .onConflictDoUpdate({
          set: row,
          target: [offers.productId, offers.location],
        }),
    ),
    ...chunkRows(diff.log).map((rows) => database.insert(changes).values(rows)),
  ]);
};

export const storeAuction = async (
  database: Database,
  polled: AuctionListing[],
  now: number,
) => {
  const onOffer = await database
    .select()
    .from(auctionServers)
    .where(isNull(auctionServers.leftAt));
  const known = new Set(onOffer.map(({ id }) => id));
  const unknown = polled.map(({ id }) => id).filter((id) => !known.has(id));
  // A server can return after it left, so new IDs are looked up as well.
  const returned = await Promise.all(
    chunkIds(unknown).map((ids) =>
      database
        .select()
        .from(auctionServers)
        .where(inArray(auctionServers.id, ids)),
    ),
  );
  const diff = diffAuction([...onOffer, ...returned.flat()], polled, now);

  await runBatch(database, [
    ...diff.upserts.map((row) =>
      database
        .insert(auctionServers)
        .values(row)
        .onConflictDoUpdate({ set: row, target: auctionServers.id }),
    ),
    ...chunkRows(diff.prices).map((rows) =>
      database.insert(auctionPrices).values(rows).onConflictDoNothing(),
    ),
    // Written only when a configuration got cheaper or more numerous today.
    ...chunkRows(dailyLows(polled, now)).map((rows) =>
      database
        .insert(auctionDaily)
        .values(rows)
        .onConflictDoUpdate({
          set: {
            count: sql`max(count, excluded.count)`,
            lowest: sql`min(lowest, excluded.lowest)`,
          },
          setWhere: sql`excluded.lowest < lowest or excluded.count > count`,
          target: [auctionDaily.configKey, auctionDaily.day],
        }),
    ),
    ...chunkIds(diff.missing).map((ids) =>
      database
        .update(auctionServers)
        .set({ missingSince: now })
        .where(inArray(auctionServers.id, ids)),
    ),
    ...chunkIds(diff.left).map((ids) =>
      database
        .update(auctionServers)
        .set({ leftAt: sql`${auctionServers.missingSince}` })
        .where(inArray(auctionServers.id, ids)),
    ),
  ]);

  // Listed for the first time in this poll.
  return diff.upserts
    .filter(({ firstSeen }) => firstSeen === now)
    .map(({ id }) => id);
};

const HOUR = 3_600;

export const storeAuctionStats = async (database: Database, now: number) => {
  const rows = await database
    .select()
    .from(auctionServers)
    .where(
      and(isNull(auctionServers.leftAt), isNull(auctionServers.missingSince)),
    );
  const stats = aggregateAuction(rows, now - (now % HOUR));

  await runBatch(
    database,
    chunkRows(stats).map((chunk) =>
      database.insert(auctionStats).values(chunk).onConflictDoNothing(),
    ),
  );
};

export const storeTaxRates = async (
  database: Database,
  rates: Array<typeof taxRates.$inferInsert>,
) => {
  await runBatch(
    database,
    rates.map((row) =>
      database
        .insert(taxRates)
        .values(row)
        .onConflictDoUpdate({ set: row, target: taxRates.code }),
    ),
  );
};
