import { describe, expect, it } from 'vitest';

import { auctionSchema, parseAuction } from '~/sources/auction.ts';
import {
  parsePricing,
  parseServerTypes,
  pricingSchema,
  serverTypesSchema,
} from '~/sources/cloud.ts';
import { dedicatedSchema, parseDedicated } from '~/sources/dedicated.ts';
import { cleanName, slugify } from '~/sources/text.ts';

import auction from '../fixtures/auction.json' with { type: 'json' };
import dedicatedEur from '../fixtures/dedicated-eur.json' with { type: 'json' };
import dedicatedUsd from '../fixtures/dedicated-usd.json' with { type: 'json' };
import pricing from '../fixtures/pricing.json' with { type: 'json' };
import serverTypes from '../fixtures/server-types.json' with { type: 'json' };

const NOW = Date.parse('2026-12-31T18:00:00Z') / 1_000;

describe('auction feed', () => {
  const servers = parseAuction(auctionSchema.parse(auction));

  it('reads price, location and next drop', () => {
    expect(servers[0]).toMatchObject({
      cpu: 'Intel Core i7-6700',
      datacenter: 'FSN1-DC1',
      hdd: [4_000, 4_000],
      ipv4Price: 1.7,
      location: 'fsn1',
      price: 85,
      ramGb: 64,
    });
    expect(servers[0]?.nextDropAt).toBeGreaterThan(NOW);
  });

  it('extracts the GPU model', () => {
    expect(servers.some(({ gpu }) => gpu === 'GeForce GTX 1080')).toBe(true);
  });

  it('ignores servers without a price', () => {
    const feed = auctionSchema.parse(auction);
    const [first] = feed.server;

    if (first === undefined) {
      throw new Error('The fixture is empty');
    }

    first.Prices.monthly.EUR = 0;

    expect(parseAuction(feed)).toHaveLength(servers.length - 1);
  });
});

describe('cloud API', () => {
  const types = parseServerTypes(serverTypesSchema.parse(serverTypes), NOW);

  it('drops locations a type was withdrawn from', () => {
    const type = types.find(({ name }) => name === 'CPX11');

    expect(type?.offers.map(({ location }) => location).toSorted()).toEqual([
      'ash',
      'hil',
    ]);
  });

  it('keeps prices per location', () => {
    const prices = Object.fromEntries(
      types
        .find(({ name }) => name === 'CCX13')
        ?.offers.map((offer) => [offer.location, offer.priceMonthly]) ?? [],
    );

    expect(prices).toMatchObject({ hel1: 36.49, nbg1: 42.99 });
  });

  it('reads add-on prices', () => {
    const addons = parsePricing(pricingSchema.parse(pricing));

    expect(addons.find(({ id }) => id === 'addon:volume')?.offers).toEqual([
      expect.objectContaining({ location: 'all', priceMonthly: 0.0572 }),
    ]);
  });

  it('refuses prices in another currency', () => {
    const feed = pricingSchema.parse(pricing);

    feed.pricing.currency = 'USD';

    expect(() => parsePricing(feed)).toThrow('EUR');
  });
});

describe('dedicated feed', () => {
  const models = parseDedicated(
    dedicatedSchema.parse(dedicatedEur),
    dedicatedSchema.parse(dedicatedUsd),
  );

  it('removes the IPv4 address from the price', () => {
    const model = models.find(({ name }) => name === 'AX42');

    expect(model?.offers[0]).toMatchObject({
      priceMonthly: 97.3,
      priceMonthlyUsd: 117.1,
      setup: 49,
    });
  });

  it('adds up every drive', () => {
    const model = models.find(({ name }) => name === 'SX65');

    expect(model?.specs).toMatchObject({
      diskGb: 90_000,
      storage: '2x 1 TB NVMe, 4x 22 TB HDD',
    });
  });

  it('reads the GPU', () => {
    expect(models.find(({ name }) => name === 'GEX45')?.specs.gpu).toContain(
      'NVIDIA RTX PRO 4000',
    );
  });
});

describe('names', () => {
  it('merges spellings of the same CPU', () => {
    expect(cleanName('AMD Ryzen™ 7 PRO  8700GE')).toBe(
      'AMD Ryzen 7 PRO 8700GE',
    );
    expect(slugify(cleanName('Intel XEON E-2176G'))).toBe('intel-xeon-e-2176g');
  });
});
