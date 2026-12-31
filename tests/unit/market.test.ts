import { describe, expect, it } from 'vitest';

import type { RentalOption } from '../../app/lib/cost.ts';

import {
  alternativesTo,
  cheapestByMemory,
  cheapestByNeed,
  dropsPerHour,
  priceBands,
  rankByCost,
} from '../../app/lib/market.ts';

const option = (change: Partial<RentalOption>): RentalOption => ({
  cores: 8,
  diskGb: 1_000,
  href: '/dedicated/a',
  id: 'a',
  ipv4: 0,
  kind: 'Dedicated',
  locations: ['fsn1'],
  monthly: 100,
  name: 'A',
  ramGb: 64,
  setup: 0,
  storage: '1 TB',
  ...change,
});
const NEED = { cores: 8, disk: 500, months: 1, ram: 64 };

const cheapWithSetup = option({
  href: '/dedicated/b',
  id: 'b',
  monthly: 80,
  setup: 120,
});
const auction = option({ href: '/auction/1', id: 'c', kind: 'Auction' });

const idsAfter = (months: number) =>
  rankByCost([auction, cheapWithSetup], { ...NEED, months }, false).map(
    ({ id }) => id,
  );

describe('rankByCost', () => {
  it('spreads the setup fee over the rental', () => {
    expect(idsAfter(1)).toEqual(['c', 'b']);
    expect(idsAfter(12)).toEqual(['b', 'c']);
  });

  it('drops servers that are too small but keeps unknown core counts', () => {
    const options = [
      option({ cores: 4, id: 'few' }),
      option({ id: 'little', ramGb: 32 }),
      option({ cores: null, id: 'unknown' }),
    ];

    expect(rankByCost(options, NEED, false).map(({ id }) => id)).toEqual([
      'unknown',
    ]);
  });
});

describe('cheapestByMemory', () => {
  it('names the cheapest of each kind and the winner', () => {
    const [tier, empty] = cheapestByMemory(
      [auction, cheapWithSetup],
      [64, 128],
      12,
      false,
    );

    expect(tier?.winner).toBe('Dedicated');
    expect(tier?.best.Auction?.id).toBe('c');
    expect(empty).toEqual({ best: {}, ramGb: 128, winner: null });
  });
});

describe('cheapestByNeed', () => {
  it('names the winner for each need, or nobody', () => {
    const [small, huge] = cheapestByNeed(
      [auction, cheapWithSetup],
      [
        ['Small', { cores: 4, disk: 0, ram: 16 }],
        ['Huge', { cores: 0, disk: 50_000, ram: 0 }],
      ],
      1,
      false,
    );

    expect(small).toMatchObject({ label: 'Small', winner: 'Auction' });
    expect(huge).toMatchObject({ best: {}, winner: null });
  });
});

describe('alternativesTo', () => {
  it('leaves out the product itself and repeated products', () => {
    const repeated = option({ ...auction, id: 'c2', monthly: 130 });

    expect(
      alternativesTo([auction, repeated, cheapWithSetup], '/dedicated/b', {
        ramGb: 64,
      }).options.map(({ id }) => id),
    ).toEqual(['c']);
  });
});

describe('priceBands', () => {
  it('counts every price once', () => {
    const prices = [70, 99, 100, 149.99, 1_000];
    const bands = priceBands(prices);

    expect(bands.reduce((sum, { count }) => sum + count, 0)).toBe(
      prices.length,
    );
    expect(bands[0]).toEqual({ count: 2, from: 70, to: 100 });
  });

  it('is empty without prices', () => {
    expect(priceBands([])).toEqual([]);
  });
});

describe('dropsPerHour', () => {
  it('puts each drop in its hour and ignores the rest', () => {
    expect(
      dropsPerHour([0, 3_599, 3_600, 7_200, null], 0, 2).map(
        ({ count }) => count,
      ),
    ).toEqual([2, 1]);
  });
});
