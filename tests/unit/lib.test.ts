import { describe, expect, it } from 'vitest';

import type { ChangeEvent } from '../../workers/queries/changes.ts';

import { ticksFor } from '../../app/components/chart-frame.ts';
import { buildAtom, escapeXml } from '../../app/lib/atom.ts';
import { matchesFilter, readFilter } from '../../app/lib/auction-filter.ts';
import { totalCost } from '../../app/lib/cost.ts';
import {
  collapseFlips,
  describeChange,
  hrefOf,
  newestOfEach,
} from '../../app/lib/describe-change.ts';
import { mergeSeries, shareOfTime } from '../../app/lib/history.ts';

describe('shareOfTime', () => {
  it('weighs states by how long they lasted', () => {
    const points = [
      { at: 0, value: 1 },
      { at: 75, value: 0 },
    ];

    expect(shareOfTime(points, 0, 100)).toBe(0.75);
  });

  it('counts only from the first record', () => {
    expect(shareOfTime([{ at: 50, value: 1 }], 0, 100)).toBe(1);
  });

  it('uses the state from before the period', () => {
    expect(shareOfTime([{ at: 0, value: 1 }], 50, 100)).toBe(1);
  });

  it('has no answer without data', () => {
    expect(shareOfTime([], 0, 100)).toBeNull();
  });
});

describe('mergeSeries', () => {
  it('joins locations with the same history', () => {
    const points = [{ at: 1, value: 5 }];
    const merged = mergeSeries([
      { location: 'fsn1', points },
      { location: 'hel1', points: [{ at: 1, value: 4 }] },
      { location: 'nbg1', points: [{ at: 1, value: 5 }] },
    ]);

    expect(merged.map(({ locations }) => locations)).toEqual([
      ['fsn1', 'nbg1'],
      ['hel1'],
    ]);
  });
});

describe('totalCost', () => {
  it('adds setup once and IPv4 every month', () => {
    const option = { ipv4: 1.7, monthly: 100, setup: 50 };

    expect(totalCost(option, 12, false)).toBe(1_250);
    expect(totalCost(option, 12, true)).toBeCloseTo(1_270.4);
  });
});

describe('auction filter', () => {
  const server = {
    cpu: 'AMD Ryzen 5 3600',
    cpuCount: 1,
    cpuSlug: 'amd-ryzen-5-3600',
    ecc: 0,
    gpu: null,
    hddGb: 0,
    location: 'fsn1',
    nvme: [512, 512],
    nvmeGb: 1_024,
    price: 90,
    ramGb: 64,
    sataGb: 0,
  };
  const matches = (query: string) =>
    matchesFilter(server, readFilter(new URLSearchParams(query)));

  it.each([
    ['', true],
    ['drives=2', true],
    ['drives=4', false],
    ['cpu=ryzen', true],
    ['cpu=epyc', false],
    ['ram=64&max=90', true],
    ['ram=128', false],
    ['max=89', false],
    ['storage=hdd', false],
    ['disk=1000&storage=nvme', true],
    ['location=hel1', false],
    ['ecc=1', false],
    ['gpu=1', false],
    ['ram=abc&max=-5', true],
  ])('%s', (query, isMatch) => {
    expect(matches(query)).toBe(isMatch);
  });
});

describe('ticksFor', () => {
  it('covers the range with round steps', () => {
    expect(ticksFor(82, 97)).toEqual([80, 85, 90, 95, 100]);
  });

  it('copes with a flat line', () => {
    const ticks = ticksFor(5, 5);

    expect(ticks[0]).toBeLessThanOrEqual(5);
    expect(ticks.every(Number.isFinite)).toBe(true);
  });
});

describe('change text', () => {
  const change: ChangeEvent = {
    at: 0,
    field: 'priceMonthly',
    id: '1',
    kind: 'cloud',
    locations: ['fsn1'],
    name: 'CX23',
    newValue: 5.99,
    oldValue: 5.49,
    productId: 'cloud:cx23',
  };

  it('describes prices and stock', () => {
    expect(describeChange(change)).toBe('Monthly price €5.49 to €5.99');
    expect(describeChange({ ...change, field: 'available', newValue: 0 })).toBe(
      'Out of stock',
    );
  });

  it('links to the right page', () => {
    expect(hrefOf('cloud', 'cloud:cx23')).toBe('/cloud/cx23');
    expect(hrefOf('addon', 'addon:volume')).toBe('/extras');
  });
});

describe('atom feed', () => {
  it('escapes text', () => {
    expect(escapeXml('<a & "b">')).toBe('&lt;a &amp; &quot;b&quot;&gt;');
  });

  it('uses the newest entry as the feed date', () => {
    const feed = buildAtom({
      entries: [{ at: 0, id: 'x', link: 'x', summary: '', title: 'A & B' }],
      now: 1_000,
      self: 'https://example.com/feed.xml?a=1&b=2',
      title: 'Test',
    });

    expect(feed).toContain('<updated>1970-01-01T00:00:00.000Z</updated>');
    expect(feed).toContain('a=1&amp;b=2');
    expect(feed).toContain('<title>A &amp; B</title>');
  });
});

const CAX11 = 'cloud:cax11';

const flip = (id: number, productId: string, location: string) => ({
  field: 'available',
  id,
  locations: [location],
  productId,
});

describe('a short list of changes', () => {
  it('keeps only the newest of each product, field and place', () => {
    const kept = newestOfEach([
      flip(1, CAX11, 'fsn1'),
      flip(2, CAX11, 'fsn1'),
      flip(3, CAX11, 'hel1'),
      flip(4, 'cloud:cx23', 'fsn1'),
      flip(5, CAX11, 'fsn1'),
    ]);

    expect(kept.map(({ id }) => id)).toEqual([1, 3, 4]);
  });

  it('drops a place that a newer change already covers', () => {
    const kept = newestOfEach([
      flip(1, CAX11, 'fsn1'),
      { ...flip(2, CAX11, 'fsn1'), locations: ['fsn1', 'nbg1'] },
    ]);

    expect(kept.map(({ locations }) => locations)).toEqual([
      ['fsn1'],
      ['nbg1'],
    ]);
  });
});

const stockChange = (id: string, at: number, newValue: number) =>
  ({
    at,
    field: 'available',
    id,
    kind: 'cloud',
    locations: ['fsn1'],
    name: 'CAX11',
    newValue,
    oldValue: 1 - newValue,
    productId: CAX11,
  }) as ChangeEvent;

describe('a log of changes', () => {
  it('keeps one stock row per product, place and day', () => {
    const day = 86_400 * 20_000;
    const rows = collapseFlips([
      stockChange('4', day + 900, 1),
      stockChange('3', day + 600, 0),
      stockChange('2', day + 300, 1),
      stockChange('1', day - 50, 0),
    ]);

    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ at: day + 900, newValue: 1, times: 3 });
    expect(rows.map((row) => describeChange(row))).toEqual([
      'Back in stock, changed 3 times that day',
      'Out of stock',
    ]);
    expect(rows[1]?.times).toBeUndefined();
  });

  it('leaves price changes alone', () => {
    const price = { ...stockChange('9', 500, 1), field: 'priceMonthly' };

    expect(collapseFlips([price, { ...price, id: '8' }])).toHaveLength(2);
  });
});
