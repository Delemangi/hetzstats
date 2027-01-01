import { describe, expect, it } from 'vitest';

import type { MarketRow } from '../../app/lib/expect.ts';

import { readFilter } from '../../app/lib/auction-filter.ts';
import { expectedPrice, specQuery } from '../../app/lib/expect.ts';

const DAY = 86_400;
const NOW = 100 * DAY;

const row = (id: number, change: Partial<MarketRow> = {}): MarketRow => ({
  configKey: 'a',
  cpu: 'Intel Core i7-6700',
  cpuCount: 1,
  cpuSlug: 'intel-core-i7-6700',
  driveCount: 2,
  drops: 0,
  ecc: 0,
  firstPrice: 100,
  firstSeen: NOW - 10 * DAY,
  gpu: null,
  hddGb: 0,
  id,
  leftAt: NOW - 9 * DAY,
  location: 'FSN1',
  nvmeGb: 1_000,
  price: 100,
  ramGb: 64,
  sataGb: 0,
  ...change,
});

const filterOf = (query: string) => readFilter(new URLSearchParams(query));

describe('expectedPrice', () => {
  // One server a day for ten days, each a euro dearer than the last, and a
  // larger one that is always there.
  const market = [
    ...Array.from({ length: 10 }, (_, index) =>
      row(index, {
        firstSeen: NOW - (index + 1) * DAY + 3_600,
        leftAt: NOW - index * DAY - 3_600,
        price: 80 + index,
      }),
    ),
    row(50, {
      firstSeen: NOW - 40 * DAY,
      leftAt: null,
      price: 200,
      ramGb: 128,
    }),
    // Gone within minutes: nobody could have chosen it.
    row(51, { firstSeen: NOW - DAY, leftAt: NOW - DAY + 60, price: 10 }),
  ];

  it('takes the cheapest match of each day', () => {
    expect(expectedPrice(market, filterOf('ram=64'), NOW, 10)).toMatchObject({
      catchable: 85,
      days: 10,
      window: 10,
    });
  });

  it('prices separately what stayed at least a day', () => {
    // Only the large server stayed that long.
    expect(
      expectedPrice(market, filterOf('ram=64'), NOW, 10)?.standing,
    ).toEqual({ high: 200, low: 200, median: 200 });
  });

  it('ignores a price cap, which would bend the range', () => {
    expect(
      expectedPrice(market, filterOf('ram=64&max=82&deal=1'), NOW, 10)
        ?.catchable,
    ).toBe(85);
  });

  it('says nothing when such a server was rarely on offer', () => {
    expect(
      expectedPrice(market.slice(0, 5), filterOf('ram=64'), NOW, 30),
    ).toBeNull();
  });
});

describe('specQuery', () => {
  it('keeps hardware and drops price and verdict', () => {
    expect(
      specQuery(new URLSearchParams('max=90&ram=64&deal=1&sort=new&cores=8')),
    ).toBe('cores=8&ram=64');
  });
});
