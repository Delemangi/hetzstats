import { describe, expect, test } from 'vitest';

import type { RackUnit } from '../../app/lib/rack.ts';

import { toRacks } from '../../app/lib/rack.ts';

const unitsIn = (location: string, count: number) =>
  Array.from({ length: count }, (_, id) => ({ id, location }) as RackUnit);

describe('racks', () => {
  test('stand in one row, one location after the other', () => {
    const { height, racks } = toRacks(
      [...unitsIn('nbg1', 3), ...unitsIn('fsn1', 85), ...unitsIn('hel1', 40)],
      12,
    );

    expect(racks.length).toBeLessThanOrEqual(12);
    expect(racks[0]).toMatchObject({ count: 85, location: 'fsn1' });
    expect(racks.at(-1)).toMatchObject({ count: 3, location: 'nbg1' });
    expect(racks.every(({ units }) => units.length <= height)).toBe(true);
    expect(racks.flatMap(({ units }) => units)).toHaveLength(128);
  });

  test('an empty auction has none', () => {
    expect(toRacks([], 12).racks).toEqual([]);
  });
});
