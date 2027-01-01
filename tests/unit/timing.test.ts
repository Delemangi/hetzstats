import { describe, expect, it } from 'vitest';

import type { MarketServer } from '../../app/lib/guidance.ts';

import {
  alternativeFinder,
  analyzeTiming,
  bestHours,
  isBargain,
} from '../../app/lib/timing.ts';

const MINUTE = 60;
const HOUR = 3_600;
const DAY = 86_400;
// Monday 5 January 2026, 00:00 in Berlin.
const START = 1_767_567_600;

const server = (
  id: number,
  change: Partial<MarketServer> = {},
): MarketServer => ({
  configKey: 'a',
  cpu: 'Intel Core i7-6700',
  cpuCount: 1,
  cpuSlug: 'intel-core-i7-6700',
  drops: 0,
  firstPrice: change.price ?? 100,
  firstSeen: START,
  gpu: null,
  hddGb: 0,
  id,
  leftAt: null,
  nvmeGb: 1_000,
  price: 100,
  ramGb: 64,
  sataGb: 0,
  ...change,
});

describe('alternativeFinder', () => {
  const at = START + 2 * HOUR;
  const target = server(1, { firstSeen: at, price: 50 });

  it('takes the cheapest server that is at least as large', () => {
    const find = alternativeFinder([
      target,
      server(2, { price: 40, ramGb: 32 }),
      server(3, { hddGb: 8_000, nvmeGb: 0, price: 45 }),
      server(4, { price: 90, ramGb: 128 }),
      server(5, { price: 95 }),
    ]);

    expect(find(target, at)).toBe(90);
  });

  it('counts the same CPU with fewer drives, if it has an SSD too', () => {
    const mixed = server(1, { firstSeen: at, hddGb: 2_000, price: 45 });
    const find = alternativeFinder([
      mixed,
      server(2, { price: 86 }),
      server(3, { cpuSlug: 'intel-core-i7-8700', price: 70 }),
      server(4, { hddGb: 4_000, nvmeGb: 0, price: 60 }),
      server(5, { hddGb: 4_000, price: 281 }),
    ]);

    expect(find(mixed, at)).toBe(86);
  });

  it('ignores servers not on offer then, or only for minutes', () => {
    const find = alternativeFinder([
      server(2, { leftAt: START + HOUR, price: 60 }),
      server(3, { firstSeen: at + 1, price: 61 }),
      server(4, { firstSeen: at - MINUTE, leftAt: at + MINUTE, price: 62 }),
      server(5, { price: 95 }),
    ]);

    expect(find(target, at)).toBe(95);
  });

  it('does not judge GPUs or unknown CPUs', () => {
    const find = alternativeFinder([server(5)]);

    expect(find({ ...target, gpu: 'RTX 4000' }, at)).toBeNull();
    expect(find({ ...target, cpuSlug: 'unknown' }, at)).toBeNull();
    expect(isBargain(1, null)).toBe(false);
  });
});

describe('analyzeTiming', () => {
  const now = START + 3 * HOUR;
  const arrival = (id: number, price: number, leftAfter: null | number) =>
    server(id, {
      firstSeen: START + 2 * HOUR,
      leftAt: leftAfter === null ? null : START + 2 * HOUR + leftAfter,
      price,
    });
  const timing = analyzeTiming(
    [
      server(1),
      ...[5, 5, 5, 5].map((minutes, index) =>
        arrival(index + 10, 50, minutes * MINUTE),
      ),
      arrival(20, 50, null),
      arrival(21, 50, null),
      arrival(30, 100, null),
    ],
    START,
    now,
  );

  it('leaves out servers whose start is unknown', () => {
    expect(timing.judged).toBe(7);
    expect(timing.bargains).toHaveLength(6);
  });

  it('says how fast bargains go, and nothing on too few servers', () => {
    const [bargain, usual] = timing.speeds;

    expect(bargain?.halfLife).toBe(5 * MINUTE);
    expect(bargain?.gone[0]).toBeCloseTo(4 / 6);
    expect(bargain?.gone[1]).toBeCloseTo(4 / 6);
    // Nobody has watched one for six hours.
    expect(bargain?.gone[2]).toBeNull();
    expect(usual).toMatchObject({ count: 1, halfLife: null });
    expect(usual?.gone[0]).toBeNull();
  });

  it('counts bargains by German hour', () => {
    expect(timing.week[0]?.[2]).toEqual({ bargains: 6, hours: 1 });
    expect(timing.hours[3]).toEqual({ bargains: 0, hours: 0 });
  });

  it('measures what a day of waiting saves', () => {
    const market = Array.from({ length: 6 }, (_, id) =>
      server(id, { drops: 2, firstPrice: 102 }),
    );

    expect(analyzeTiming(market, START, START + DAY).drop?.perDay).toBeCloseTo(
      2,
    );
    expect(timing.drop).toBeNull();
  });

  it('stays quick with months of servers', () => {
    const market = Array.from({ length: 20_000 }, (_, id) =>
      server(id, {
        firstSeen: START + id * 6 * MINUTE,
        leftAt: START + id * 6 * MINUTE + 12 * HOUR,
        price: 50 + (id % 60),
      }),
    );
    const from = performance.now();

    analyzeTiming(market, START, START + 90 * DAY);

    expect(performance.now() - from).toBeLessThan(3_000);
  });
});

const hours = (days: number) =>
  Array.from({ length: 24 }, (_, hour) => ({
    bargains: hour === 23 || hour === 0 ? 20 : 1,
    hours: days,
  }));

describe('bestHours', () => {
  it('can run past midnight', () => {
    expect(bestHours(hours(10))).toMatchObject({ from: 22, to: 1 });
  });

  it('waits for a week of records', () => {
    expect(bestHours(hours(2))).toBeNull();
  });
});
