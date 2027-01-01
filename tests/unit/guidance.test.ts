import { describe, expect, it } from 'vitest';

import type { MarketServer } from '../../app/lib/guidance.ts';

import {
  goodPrice,
  guide,
  guideFromDays,
  judge,
  standingLows,
  toTrend,
} from '../../app/lib/guidance.ts';
import { summarize } from '../../app/lib/statistics.ts';
import { buildPriceGuide } from '../../workers/queries/price-guide.ts';

const HOUR = 3_600;

const server = (id: number, change: Partial<MarketServer> = {}) => ({
  configKey: 'a',
  cpu: 'Intel Core i7-6700',
  cpuCount: 1,
  cpuSlug: 'intel-core-i7-6700',
  drops: 0,
  firstPrice: 100,
  firstSeen: 1_000,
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

const many = (prices: number[], change: Partial<MarketServer> = {}) =>
  prices.map((price, index) => server(index + 10, { price, ...change }));

describe('usual prices', () => {
  it('leave out listings that were gone within the hour', () => {
    const snapped = many([50, 50, 50, 50, 50, 50, 50], {
      firstSeen: 5_000,
      leftAt: 5_120,
    });
    const standing = many([86, 86, 87, 88, 88, 90]).map((peer, index) => ({
      ...peer,
      id: index + 100,
    }));
    const guidance = guide(
      server(1, { price: 86 }),
      [...snapped, ...standing],
      0,
    );

    expect(guidance?.summary.median).toBe(87.5);
    expect(guide(server(1), snapped, 0)).toBeNull();
  });
});

describe('judge', () => {
  it('does not call a saving of a euro good', () => {
    const summary = summarize([85, 86, 87, 87, 88, 88]);

    expect(judge(85, summary)).toBe('usual');
    expect(goodPrice(summary)).toBeCloseTo(82.65);
  });

  it('separates good, usual and high prices', () => {
    const summary = summarize([80, 90, 100, 110, 120]);

    expect(judge(90, summary)).toBe('good');
    expect(judge(100, summary)).toBe('usual');
    expect(judge(106, summary)).toBe('high');
  });
});

describe('guide', () => {
  it('returns nothing without enough similar servers', () => {
    expect(guide(server(1), many([90, 91, 92]), 0)).toBeNull();
  });

  it('does not count the server itself', () => {
    const market = [server(1), ...many([90, 90, 90, 90, 90])];

    expect(guide(server(1), market, 0)).toBeNull();
  });

  it('never compares with CPUs that have another core count', () => {
    const market = many([500, 500, 500, 500, 500, 500], {
      configKey: 'b',
      cpu: 'AMD EPYC 7502P',
      cpuSlug: 'amd-epyc-7502p',
    });

    expect(guide(server(1), market, 0)).toBeNull();
  });

  it('falls back to CPUs with as many cores and says so', () => {
    const market = many([90, 90, 90, 90, 90, 90], {
      configKey: 'b',
      cpu: 'Intel Core i7-7700',
      cpuSlug: 'intel-core-i7-7700',
    });
    const guidance = guide(server(1), market, 0);

    expect(guidance?.isSameCpu).toBe(false);
    expect(guidance?.basis).toBe('any 4-core CPU, 64 GB RAM, NVMe');
    expect(guidance?.difference).toBeCloseTo(11.11);
  });

  it('prefers the prices at which servers left', () => {
    const market = [
      ...many([200, 200, 200, 200, 200, 200]),
      ...many([90, 90, 90, 90, 90, 90], { leftAt: 1_000 + 48 * HOUR }),
    ];
    const guidance = guide(server(1), market, 0);

    expect(guidance?.isFromExits).toBe(true);
    expect(guidance?.summary.median).toBe(90);
    expect(guidance?.exits?.medianHours).toBe(48);
    expect(guidance?.exits?.medianDiscount).toBeCloseTo(0.1);
  });

  it('ignores the waiting time of servers older than the record', () => {
    const market = many([90, 90, 90, 90, 90, 90], { leftAt: 5_000 });

    expect(guide(server(1), market, 1_000)?.exits).toBeNull();
  });
});

describe('buildPriceGuide', () => {
  it('groups by CPU and RAM and finds the cheapest on offer', () => {
    const rows = buildPriceGuide([
      ...many([80, 100, 100, 100, 100, 120]),
      ...many([50, 60], { ramGb: 128 }),
    ]);

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      current: { price: 80, verdict: 'good' },
      onOffer: 6,
      ramGb: 64,
    });
  });

  it('keeps a combination that is no longer on offer', () => {
    const rows = buildPriceGuide(
      many([80, 90, 100, 100, 110, 120], { leftAt: 9_000 }),
    );

    expect(rows[0]?.current).toBeNull();
  });
});

describe('judge', () => {
  it('calls a price far below the median good, whatever the cheapest quarter', () => {
    const summary = summarize([52, 60, 125, 126, 130, 131, 138]);

    expect(judge(69, summary)).toBe('good');
    expect(judge(120, summary)).toBe('usual');
  });
});

describe('standingLows', () => {
  const START = 1_000 * 86_400;

  it('leaves out servers that were gone within the hour', () => {
    const lows = standingLows(
      [
        { firstSeen: START + 60, leftAt: null, price: 90 },
        { firstSeen: START + 120, leftAt: START + 600, price: 50 },
      ],
      [],
      START + 7_200,
    );

    expect(lows).toStrictEqual([{ day: START, lowest: 90 }]);
  });

  it('gives one low for each day a server stood', () => {
    const lows = standingLows(
      [
        { firstSeen: START - 3 * 86_400 + 60, leftAt: null, price: 90 },
        { firstSeen: START - 86_400 + 60, leftAt: START - 60, price: 80 },
      ],
      [],
      START + 7_200,
    );

    expect(lows.map(({ lowest }) => lowest)).toStrictEqual([90, 90, 80, 90]);
  });

  it('takes the recorded low of a day where a server cost more then', () => {
    const lows = standingLows(
      [{ firstSeen: START - 86_400 + 60, leftAt: null, price: 90 }],
      [
        { day: START - 86_400, lowest: 99 },
        { day: START, lowest: 40 },
      ],
      START + 7_200,
    );

    expect(lows.map(({ lowest }) => lowest)).toStrictEqual([99, 90]);
  });
});

describe('guideFromDays', () => {
  const DAY = 86_400;
  const days = (count: number) =>
    Array.from({ length: count }, (_, index) => ({
      day: (1_000 - index) * DAY,
      lowest: 100 + (index % 3),
    }));

  it('needs a week of days, and falls back to similar servers', () => {
    expect(guideFromDays(90, days(6), null)).toBeNull();
    expect(guideFromDays(90, days(7), null)).toMatchObject({
      days: 7,
      verdict: 'good',
    });
  });

  it('judges against the last 30 days only', () => {
    const old = Array.from({ length: 60 }, (_, index) => ({
      day: (900 - index) * DAY,
      lowest: 70,
    }));

    expect(guideFromDays(101, [...days(30), ...old], null)).toMatchObject({
      days: 30,
      verdict: 'usual',
    });
  });

  it('draws ninety days as thirty points that end at the price now', () => {
    const trend = toTrend(days(10), 95, 1_000 * DAY + 60);

    expect(trend).toHaveLength(30);
    expect(trend.at(-1)).toBe(95);
    expect(trend.at(-2)).toBe(100);
    expect(trend[0]).toBeNull();
  });
});
