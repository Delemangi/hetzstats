import { describe, expect, it } from 'vitest';

import type { JudgedServer } from '../../workers/queries/auction.ts';

import {
  canonicalQuery,
  describeFilter,
  readFilter,
} from '../../app/lib/auction-filter.ts';
import {
  readStockAlert,
  STOCK_MARK,
  stockQuery,
} from '../../app/lib/stock-alert.ts';
import { messageFor, stockMessageFor } from '../../workers/push/alerts.ts';

const server = (id: number, change: Partial<JudgedServer> = {}) =>
  ({
    cpu: 'AMD Ryzen 5 3600',
    cpuCount: 1,
    cpuSlug: 'amd-ryzen-5-3600',
    ecc: 0,
    gpu: null,
    guidance: null,
    hdd: [],
    hddGb: 0,
    id,
    isBargain: false,
    location: 'fsn1',
    nextPrice: null,
    nvme: [512, 512],
    nvmeGb: 1_024,
    price: 60,
    ramGb: 64,
    sata: [],
    sataGb: 0,
    ...change,
  }) as JudgedServer;

describe('messageFor', () => {
  it('says nothing when no new server matches', () => {
    expect(messageFor('ram=128', [server(1)])).toBeNull();
    expect(messageFor('bargain=1', [server(1)])).toBeNull();
  });

  it('names a single server and links to it', () => {
    const message = messageFor('bargain=1', [
      server(1, { isBargain: true, nextPrice: 80 }),
      server(2),
    ]);

    expect(message).toMatchObject({ tag: 'server-1', url: '/auction/1' });
    expect(message?.title).toContain('AMD Ryzen 5 3600, 64 GB for');
    expect(message?.body).toContain('Bargain');
  });

  it('sums up several servers and links to the search', () => {
    const message = messageFor('ram=64', [
      server(1),
      server(2, { price: 50 }),
      server(3, { ramGb: 32 }),
    ]);

    expect(message?.title).toBe('2 new auction servers match your search');
    expect(message?.url).toBe('/auction?ram=64');
  });
});

describe('the two ways of being cheap', () => {
  const good = { difference: -10, verdict: 'good' } as JudgedServer['guidance'];
  const listed = [
    server(1, { isBargain: true }),
    server(2, { guidance: good }),
    server(3),
  ];
  const urlFor = (query: string) => messageFor(query, listed)?.url;

  it('are asked for apart, and together mean either', () => {
    expect(urlFor('bargain=1')).toBe('/auction/1');
    expect(urlFor('deal=1')).toBe('/auction/2');
    expect(messageFor('bargain=1&deal=1', listed)?.title).toContain('2 new');
  });
});

describe('canonicalQuery', () => {
  it('keeps only the filter, in a fixed order', () => {
    expect(
      canonicalQuery(
        new URLSearchParams('sort=value&ram=64&group=0&bargain=1&cpu=+'),
      ),
    ).toBe('bargain=1&ram=64');
  });
});

const describeQuery = (query: string) =>
  describeFilter(readFilter(new URLSearchParams(query)), () => 'Helsinki');

describe('describeFilter', () => {
  it('puts a search into words', () => {
    expect(describeQuery('bargain=1')).toBe('Bargains');
    expect(describeQuery('ram=128&storage=nvme&location=hel1&max=100')).toBe(
      '128 GB memory or more, NVMe, Helsinki, up to €100 net',
    );
    expect(describeQuery('')).toBe('Every new server');
  });
});

const CX23 = { location: 'fsn1', productId: 'cloud:cx23' };

describe('stock alerts', () => {
  it('read back what they were written as', () => {
    expect(readStockAlert(stockQuery(CX23))).toEqual(CX23);
    // The sender finds stock alerts in the database by this.
    expect(stockQuery(CX23)).toContain(STOCK_MARK);
  });

  it('are not mistaken for an auction search, nor the other way round', () => {
    expect(readStockAlert('location=fsn1')).toBeNull();
    expect(readStockAlert('ram=64')).toBeNull();
    expect(readStockAlert('stock=cloud:cx23&location=mars')).toBeNull();
    expect(readStockAlert('stock=dedicated:ax42&location=fsn1')).toBeNull();
  });

  it('speak only when their type is back in their location', () => {
    const query = stockQuery(CX23);

    expect(stockMessageFor(query, [{ ...CX23, location: 'hel1' }])).toBeNull();
    expect(
      stockMessageFor(query, [{ ...CX23, productId: 'cloud:cax11' }]),
    ).toBeNull();
    expect(stockMessageFor('ram=64', [CX23])).toBeNull();
    expect(stockMessageFor(query, [CX23])).toMatchObject({
      title: 'CX23 is back in stock in Falkenstein',
      url: '/cloud/cx23',
    });
  });
});
