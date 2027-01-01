import { describe, expect, test } from 'vitest';

import type { RackUnit } from '../../app/lib/rack.ts';

import { pastOf, toBands, toExit } from '../../app/lib/rack.ts';

const priced = (...prices: number[]) =>
  prices.map((price, id) => ({ id, price }) as RackUnit);

const priceOf = ({ price }: RackUnit) => price;

describe('price bands', () => {
  test('hold every server once, cheapest first', () => {
    const bands = toBands(priced(95, 59.99, 60, 1_200, 85, 80), priceOf);

    expect(bands).toHaveLength(10);
    expect(bands[0]).toMatchObject({ from: null, to: 60 });
    expect(bands[0]?.units.map(priceOf)).toEqual([59.99]);
    expect(bands[1]?.units.map(priceOf)).toEqual([60]);
    expect(bands[2]?.units.map(priceOf)).toEqual([80, 85]);
    expect(bands[3]?.units.map(priceOf)).toEqual([95]);
    expect(bands.at(-1)).toMatchObject({ from: 500, to: null });
    expect(bands.at(-1)?.units.map(priceOf)).toEqual([1_200]);
    expect(bands.flatMap(({ units }) => units)).toHaveLength(6);
  });

  test('stay in place when the auction is empty', () => {
    expect(toBands([], priceOf).every(({ units }) => units.length === 0)).toBe(
      true,
    );
  });
});

const exit = (price: number, stayed: null | number) => ({
  ipv4: 0,
  price,
  stayed,
});

describe('an empty cabinet', () => {
  const band = { from: 60, to: 80, units: [] };
  test('counts what left in its price band and how fast', () => {
    const past = pastOf(
      band,
      [
        exit(59, 60),
        exit(60, 600),
        exit(70, 1_200),
        exit(79, 1_800),
        exit(80, 5),
      ],
      ({ price }) => price,
    );

    expect(past).toEqual({ count: 3, halfGoneIn: 1_200 });
  });

  test('gives no speed from fewer than three timed servers', () => {
    const past = pastOf(
      band,
      [exit(61, 600), exit(62, 900), exit(63, null)],
      ({ price }) => price,
    );

    expect(past).toEqual({ count: 3, halfGoneIn: null });
  });

  test('does not time a server whose listing is only known by day', () => {
    const server = { ipv4Price: 1.7, leftAt: 86_400 * 3 + 500, price: 50 };

    expect(toExit({ ...server, firstSeen: 86_400 * 2 }).stayed).toBeNull();
    expect(toExit({ ...server, firstSeen: 86_400 * 3 + 200 }).stayed).toBe(300);
  });
});
