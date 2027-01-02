import { describe, expect, it } from 'vitest';

import type { AuctionListing, ParsedProduct } from '~/sources/types.ts';

import { diffAuction, LEAVE_AFTER_SECONDS } from '~/jobs/diff-auction.ts';
import { diffOffers } from '~/jobs/diff-offers.ts';
import { isSuspicious } from '~/jobs/source-health.ts';

const product = (
  offers: Array<Partial<ParsedProduct['offers'][number]>>,
): ParsedProduct => ({
  id: 'cloud:cx23',
  kind: 'cloud',
  name: 'CX23',
  offers: offers.map((offer) => ({
    available: true,
    deprecated: false,
    location: 'fsn1',
    priceHourly: null,
    priceMonthly: 5.49,
    priceMonthlyUsd: null,
    recommended: false,
    setup: 0,
    trafficPrice: null,
    trafficTb: null,
    ...offer,
  })),
  specs: {},
});

describe('diffOffers', () => {
  const first = diffOffers({ offers: [], products: [] }, [product([{}])], 100);

  it('logs initial values without an old value', () => {
    expect(first.log).toContainEqual({
      at: 100,
      field: 'priceMonthly',
      location: 'fsn1',
      newValue: 5.49,
      oldValue: null,
      productId: 'cloud:cx23',
    });
  });

  it('logs nothing when nothing changed', () => {
    const next = diffOffers(first, [product([{}])], 200);

    expect(next).toEqual({ log: [], offers: [], products: [] });
  });

  it('logs price and stock changes separately', () => {
    const next = diffOffers(
      first,
      [product([{ available: false, priceMonthly: 5.99 }])],
      200,
    );

    expect(next.log.map(({ field }) => field)).toEqual([
      'available',
      'priceMonthly',
    ]);
  });

  it('marks a withdrawn location as unlisted and out of stock', () => {
    const next = diffOffers(first, [product([{ location: 'hel1' }])], 200);

    expect(next.offers).toContainEqual(
      expect.objectContaining({ available: 0, listed: 0, location: 'fsn1' }),
    );
  });

  it('retires products that disappear', () => {
    const next = diffOffers(first, [], 200);

    expect(next.products).toEqual([
      expect.objectContaining({ id: 'cloud:cx23', retiredAt: 200 }),
    ]);
  });
});

const listing = (override: Partial<AuctionListing> = {}): AuctionListing => ({
  bandwidth: 1_000,
  cpu: 'Intel Core i7-6700',
  cpuCount: 1,
  datacenter: 'FSN1-DC1',
  ecc: false,
  fixed: false,
  gpu: null,
  hdd: [],
  id: 1,
  inic: true,
  ipv4Price: 1.7,
  location: 'fsn1',
  nextDropAt: 5_000,
  nvme: [512, 512],
  price: 50,
  priceUsd: 55,
  ramGb: 64,
  sata: [],
  setup: 0,
  ...override,
});

describe('diffAuction', () => {
  const stored = diffAuction([], [listing()], 1_000).upserts;
  const saved = (nextDropAt: null | number) =>
    diffAuction(stored, [listing({ nextDropAt })], 2_000).upserts.length;

  it('records the first price', () => {
    expect(diffAuction([], [listing()], 1_000).prices).toEqual([
      { at: 1_000, price: 50, serverId: 1 },
    ]);
  });

  it('counts drops and keeps the starting price', () => {
    const { prices, upserts } = diffAuction(
      stored,
      [listing({ price: 48 })],
      2_000,
    );

    expect(prices).toEqual([{ at: 2_000, price: 48, serverId: 1 }]);
    expect(upserts[0]).toMatchObject({
      drops: 1,
      firstPrice: 50,
      firstSeen: 1_000,
      priceSince: 2_000,
    });
  });

  it('saves a next drop that moved, but not one that wobbles', () => {
    expect(saved(5_001)).toBe(0);
    expect(saved(4_941)).toBe(0);
    expect(saved(5_060)).toBe(1);
    expect(saved(null)).toBe(1);
  });

  it('waits before declaring a server gone', () => {
    expect(diffAuction(stored, [], 2_000)).toMatchObject({
      left: [],
      missing: [1],
    });

    const missing = stored.map((row) => ({ ...row, missingSince: 2_000 }));

    expect(diffAuction(missing, [], 2_100).left).toEqual([]);
    expect(diffAuction(missing, [], 2_000 + LEAVE_AFTER_SECONDS).left).toEqual([
      1,
    ]);
  });

  it('brings back a server that returns', () => {
    const gone = stored.map((row) => ({
      ...row,
      leftAt: 2_000,
      missingSince: 2_000,
    }));

    expect(diffAuction(gone, [listing()], 9_000).upserts).toEqual([
      expect.objectContaining({ leftAt: null, missingSince: null }),
    ]);
  });
});

describe('isSuspicious', () => {
  const source = {
    failures: 0,
    items: 100,
    lastError: null,
    lastErrorAt: null,
    lastOkAt: 1,
    name: 'auction',
    shrinks: 0,
  };

  it('never accepts an empty feed', () => {
    expect(isSuspicious({ ...source, shrinks: 50 }, 0)).toBe(true);
  });

  it('accepts a big drop only once it persists', () => {
    expect(isSuspicious(source, 40)).toBe(true);
    expect(isSuspicious({ ...source, shrinks: 4 }, 40)).toBe(false);
    expect(isSuspicious(source, 60)).toBe(false);
  });
});
