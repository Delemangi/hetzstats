import type { auctionServers } from '../db/schema.ts';
import type { AuctionListing } from '../sources/types.ts';

import { slugify } from '../sources/text.ts';

export type AuctionRow = typeof auctionServers.$inferSelect;

// A server must be missing this long before it counts as gone.
export const LEAVE_AFTER_SECONDS = 300;

const sum = (values: number[]) =>
  values.reduce((total, value) => total + value, 0);

// Servers with the same key are interchangeable for a buyer.
export const configKey = (listing: AuctionListing) =>
  [
    slugify(listing.cpu),
    `${listing.ramGb}gb${listing.ecc ? '-ecc' : ''}`,
    ...(['nvme', 'sata', 'hdd'] as const)
      .filter((type) => listing[type].length > 0)
      .map(
        (type) =>
          `${type}-${listing[type].toSorted((a, b) => a - b).join('-')}`,
      ),
    ...(listing.gpu === null ? [] : [slugify(listing.gpu)]),
  ].join('_');

export const toRow = (
  listing: AuctionListing,
  old: AuctionRow | undefined,
  now: number,
): AuctionRow => {
  const isPriceChanged = old?.price !== listing.price;
  const isDrop = old !== undefined && listing.price < old.price;

  return {
    ...listing,
    configKey: configKey(listing),
    cpuSlug: slugify(listing.cpu),
    drops: (old?.drops ?? 0) + Number(isDrop),
    ecc: Number(listing.ecc),
    firstPrice: old?.firstPrice ?? listing.price,
    firstSeen: old?.firstSeen ?? now,
    fixed: Number(listing.fixed),
    hddGb: sum(listing.hdd),
    inic: Number(listing.inic),
    leftAt: null,
    missingSince: null,
    nvmeGb: sum(listing.nvme),
    priceSince: isPriceChanged ? now : old.priceSince,
    sataGb: sum(listing.sata),
  };
};

const DAY = 86_400;

// What each configuration costs at least today, and how many there are.
export const dailyLows = (polled: AuctionListing[], now: number) =>
  [...Map.groupBy(polled, configKey)].map(([key, group]) => ({
    configKey: key,
    count: group.length,
    day: now - (now % DAY),
    lowest: Math.min(...group.map(({ price }) => price)),
  }));

const COMPARED: Array<keyof AuctionRow> = [
  'price',
  'priceUsd',
  'fixed',
  'leftAt',
  'missingSince',
  'configKey',
];

const DROP_TOLERANCE = 60;

// The time of the next price drop wobbles by a second from one poll to the
// next. Saving each of those would rewrite half the auction every minute.
const isDropMoved = (before: null | number, after: null | number) =>
  before === null || after === null
    ? before !== after
    : Math.abs(before - after) >= DROP_TOLERANCE;

// `stored` must hold every server on offer plus any polled ID seen before.
export const diffAuction = (
  stored: AuctionRow[],
  polled: AuctionListing[],
  now: number,
) => {
  const old = new Map(stored.map((row) => [row.id, row]));
  const polledIds = new Set(polled.map(({ id }) => id));
  const upserts: AuctionRow[] = [];
  const prices: Array<{ at: number; price: number; serverId: number }> = [];

  for (const listing of polled) {
    const previous = old.get(listing.id);
    const next = toRow(listing, previous, now);

    if (
      previous === undefined ||
      COMPARED.some((field) => previous[field] !== next[field]) ||
      isDropMoved(previous.nextDropAt, next.nextDropAt)
    ) {
      upserts.push(next);
    }

    if (previous?.price !== next.price) {
      prices.push({ at: now, price: next.price, serverId: next.id });
    }
  }

  const absent = stored.filter(
    (row) => row.leftAt === null && !polledIds.has(row.id),
  );
  const missing = absent
    .filter((row) => row.missingSince === null)
    .map(({ id }) => id);
  const left = absent
    .filter(
      (row) =>
        row.missingSince !== null &&
        now - row.missingSince >= LEAVE_AFTER_SECONDS,
    )
    .map(({ id }) => id);

  return { left, missing, prices, upserts };
};
