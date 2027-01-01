import { describe, expect, test } from 'vitest';

import type { RackUnit } from '../../app/lib/rack.ts';

import { toBands } from '../../app/lib/rack.ts';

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
