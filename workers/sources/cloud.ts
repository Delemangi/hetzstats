import { z } from 'zod';

import type { OfferState, ParsedProduct } from './types.ts';

import { fetchJson } from './fetch-json.ts';

const API = 'https://api.hetzner.cloud/v1';
const BYTES_PER_TB = 1_024 ** 4;

const amount = z.object({ net: z.coerce.number() });
const location = z.object({ location: z.string(), price_monthly: amount });
const metered = location.extend({
  included_traffic: z.number().nullish(),
  price_hourly: amount,
  price_per_tb_traffic: amount.nullish(),
});

export const serverTypesSchema = z.object({
  server_types: z.array(
    z.object({
      architecture: z.string(),
      category: z.string().nullish(),
      cores: z.number(),
      cpu_type: z.string(),
      disk: z.number(),
      locations: z.array(
        z.object({
          available: z.boolean(),
          deprecation: z.object({ unavailable_after: z.string() }).nullable(),
          name: z.string(),
          recommended: z.boolean(),
        }),
      ),
      memory: z.number(),
      name: z.string(),
      prices: z.array(metered),
    }),
  ),
});

export const pricingSchema = z.object({
  pricing: z.object({
    currency: z.string(),
    floating_ips: z.array(
      z.object({ prices: z.array(location), type: z.string() }),
    ),
    image: z.object({ price_per_gb_month: amount }),
    load_balancer_types: z.array(
      z.object({ name: z.string(), prices: z.array(metered) }),
    ),
    primary_ips: z.array(
      z.object({
        prices: z.array(location.extend({ price_hourly: amount })),
        type: z.string(),
      }),
    ),
    server_backup: z.object({ percentage: z.coerce.number() }),
    volume: z.object({ price_per_gb_month: amount }),
  }),
});

const offer = (name: string, state: Partial<OfferState>): OfferState => ({
  available: null,
  deprecated: false,
  location: name,
  priceHourly: null,
  priceMonthly: null,
  priceMonthlyUsd: null,
  recommended: false,
  setup: 0,
  trafficPrice: null,
  trafficTb: null,
  ...state,
});

const meteredOffer = (price: z.infer<typeof metered>): Partial<OfferState> => ({
  priceHourly: price.price_hourly.net,
  priceMonthly: price.price_monthly.net,
  trafficPrice: price.price_per_tb_traffic?.net ?? null,
  trafficTb:
    price.included_traffic === null || price.included_traffic === undefined
      ? null
      : price.included_traffic / BYTES_PER_TB,
});

export const parseServerTypes = (
  feed: z.infer<typeof serverTypesSchema>,
  now: number,
): ParsedProduct[] =>
  feed.server_types.map((type) => ({
    id: `cloud:${type.name}`,
    kind: 'cloud',
    name: type.name.toUpperCase(),
    // `prices` still lists locations a type has been withdrawn from, so the
    // locations array decides where it is sold.
    offers: type.locations
      .filter(
        ({ deprecation }) =>
          deprecation === null ||
          Date.parse(deprecation.unavailable_after) / 1_000 > now,
      )
      .map((entry) => {
        const price = type.prices.find((item) => item.location === entry.name);

        return offer(entry.name, {
          ...(price !== undefined && meteredOffer(price)),
          available: entry.available,
          deprecated: entry.deprecation !== null,
          recommended: entry.recommended,
        });
      }),
    specs: {
      arch: type.architecture,
      category: type.category ?? type.cpu_type,
      cores: type.cores,
      cpuType: type.cpu_type,
      diskGb: type.disk,
      ramGb: type.memory,
    },
  }));

const addon = (
  slug: string,
  name: string,
  unit: string,
  offers: OfferState[],
): ParsedProduct => ({
  id: `addon:${slug}`,
  kind: 'addon',
  name,
  offers,
  specs: { unit },
});

const IP_LABEL: Record<string, string> = { ipv4: 'IPv4', ipv6: 'IPv6' };
const everywhere = (priceMonthly: number) => [offer('all', { priceMonthly })];

export const parsePricing = ({
  pricing,
}: z.infer<typeof pricingSchema>): ParsedProduct[] => {
  // The API answers in the account's currency; anything else would be recorded
  // as a price change.
  if (pricing.currency !== 'EUR') {
    throw new Error(`Expected EUR prices, got ${pricing.currency}`);
  }

  return [
    ...pricing.primary_ips.map(({ prices, type }) =>
      addon(
        `primary-${type}`,
        `Primary ${IP_LABEL[type] ?? type}`,
        'per address',
        prices.map((price) =>
          offer(price.location, {
            priceHourly: price.price_hourly.net,
            priceMonthly: price.price_monthly.net,
          }),
        ),
      ),
    ),
    ...pricing.floating_ips.map(({ prices, type }) =>
      addon(
        `floating-${type}`,
        `Floating ${IP_LABEL[type] ?? type}`,
        'per address',
        prices.map((price) =>
          offer(price.location, { priceMonthly: price.price_monthly.net }),
        ),
      ),
    ),
    ...pricing.load_balancer_types.map(({ name, prices }) =>
      addon(
        name,
        `Load balancer ${name.toUpperCase()}`,
        'each',
        prices.map((price) => offer(price.location, meteredOffer(price))),
      ),
    ),
    addon(
      'volume',
      'Volume',
      'per GB',
      everywhere(pricing.volume.price_per_gb_month.net),
    ),
    addon(
      'snapshot',
      'Snapshot',
      'per GB',
      everywhere(pricing.image.price_per_gb_month.net),
    ),
    addon(
      'backup',
      'Server backups',
      'of the server price',
      everywhere(pricing.server_backup.percentage),
    ),
  ];
};

export const fetchServerTypes = async (token: string, now: number) => {
  const { data, raw } = await fetchJson(
    `${API}/server_types?per_page=50`,
    serverTypesSchema,
    token,
  );

  return { items: parseServerTypes(data, now), raw };
};

export const fetchPricing = async (token: string) => {
  const { data, raw } = await fetchJson(`${API}/pricing`, pricingSchema, token);

  return { items: parsePricing(data), raw };
};
