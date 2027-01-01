import type { AuctionFilter } from './auction-filter.ts';
import type { MarketServer } from './guidance.ts';

import { matchesFilter } from './auction-filter.ts';
import { stoodLong } from './guidance.ts';
import { quantile } from './statistics.ts';

const DAY = 86_400;
const MIN_DAYS = 7;
const LOW_SHARE = 0.25;
const HIGH_SHARE = 0.75;

// What the cheapest server matching a search cost, day by day, in whole
// euros.
export type Expectation = {
  // The lowest price of a typical day, from servers that can be gone within
  // hours.
  catchable: number;
  // Days on which at least one such server was on offer.
  days: number;
  // What the cheapest server that stayed at least a day cost on the middle
  // half of days. Null when such servers rarely stay that long.
  standing: null | { high: number; low: number; median: number };
  // Days looked at, with or without such a server.
  window: number;
};

export type MarketRow = MarketServer & {
  driveCount: number;
  ecc: number;
  location: string;
};

const SPEC_KEYS = [
  'cores',
  'cpu',
  'disk',
  'drives',
  'ecc',
  'gpu',
  'location',
  'ram',
  'storage',
  'vendor',
];

// The part of a search that describes hardware, without price or verdict.
export const specQuery = (params: URLSearchParams) =>
  new URLSearchParams(
    SPEC_KEYS.flatMap((key) => {
      const value = (params.get(key) ?? '').trim();

      return value === '' ? [] : [[key, value]];
    }),
  ).toString();

const sortedLows = (
  peers: MarketRow[],
  today: number,
  days: number,
  isCounted: (server: MarketRow) => boolean,
) =>
  Array.from({ length: days }, (_, index) => {
    const start = today - index * DAY;

    return Math.min(
      ...peers
        .filter(
          (server) =>
            isCounted(server) &&
            server.firstSeen < start + DAY &&
            (server.leftAt === null || server.leftAt >= start),
        )
        .map(({ price }) => price),
    );
  })
    .filter((low) => Number.isFinite(low))
    .toSorted((a, b) => a - b);

// What the cheapest server matching a search cost on each of the last days.
// A search asks for at least some hardware, so larger servers match too, and
// the cheapest match is what a buyer would have paid. Two prices come out:
// the cheapest that stayed a day or more, which anyone can get, and the
// cheapest at all, which takes watching. Null when such a server was on
// offer on too few days to say.
export const expectedPrice = (
  market: MarketRow[],
  filter: AuctionFilter,
  now: number,
  days: number,
): Expectation | null => {
  const spec = { ...filter, bargain: false, deal: false, max: 0 };
  const peers = market.filter(
    (server) => stoodLong(server) && matchesFilter(server, spec),
  );
  const today = Math.floor(now / DAY) * DAY;
  const lows = sortedLows(peers, today, days, () => true);

  if (lows.length < MIN_DAYS) {
    return null;
  }

  const staying = sortedLows(
    peers,
    today,
    days,
    // Older records only know the day a server appeared, so one of those
    // has to span two days to have surely stood for one.
    ({ firstSeen, leftAt }) =>
      (leftAt ?? now) - firstSeen >= (firstSeen % DAY === 0 ? 2 * DAY : DAY),
  );

  return {
    catchable: Math.round(quantile(lows, 1 / 2)),
    days: lows.length,
    standing:
      staying.length < MIN_DAYS
        ? null
        : {
            high: Math.round(quantile(staying, HIGH_SHARE)),
            low: Math.round(quantile(staying, LOW_SHARE)),
            median: Math.round(quantile(staying, 1 / 2)),
          },
    window: days,
  };
};
