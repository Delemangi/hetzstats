import { z } from 'zod';

import type { ParsedProduct } from './types.ts';

import { fetchJson } from './fetch-json.ts';
import { cleanName, slugify } from './text.ts';

const BASE = 'https://www.hetzner.com/_resources/app/data/app/live_data_en_';

const part = z.object({
  Amount: z.number(),
  Generation: z.string().nullish(),
  Size: z.number(),
  SizeUnit: z.string(),
  Type: z.string().nullish(),
});

export const dedicatedSchema = z.object({
  server: z.array(
    z.object({
      cpuData: z.object({
        cores: z.number(),
        cpu: z.string(),
        threads: z.number().nullish(),
      }),
      details: z.object({
        datacenter: z.record(z.string(), z.object({ datacenter: z.string() })),
      }),
      gpuData: z.object({ gpu: z.string() }).nullish(),
      name: z.string(),
      priceData: z.object({
        hourPrice: z.number(),
        ipPrice: z.object({ Hourly: z.number(), Monthly: z.number() }),
        price: z.number(),
        setupPrice: z.number(),
      }),
      product: z.object({
        category: z.string(),
        detailLink: z.string(),
        instantAvailable: z.boolean(),
      }),
      variations: z.array(
        z.object({ drive: z.array(part), ram: z.array(part) }),
      ),
    }),
  ),
});

type Feed = z.infer<typeof dedicatedSchema>;
type Part = z.infer<typeof part>;

const GB_PER_TB = 1_000;

const gigabytes = ({ Amount, Size, SizeUnit }: Part) =>
  Amount * Size * (SizeUnit === 'TB' ? GB_PER_TB : 1);

const sum = (parts: Part[]) =>
  parts.reduce((total, item) => total + gigabytes(item), 0);

const describe = (item: Part) =>
  [
    item.Amount > 1 ? `${item.Amount}x` : '',
    item.Size >= GB_PER_TB && item.SizeUnit === 'GB'
      ? `${item.Size / GB_PER_TB} TB`
      : `${item.Size} ${item.SizeUnit}`,
    item.Generation ?? '',
    item.Type ?? '',
  ]
    .filter(Boolean)
    .join(' ');

const cents = (value: number) => Math.round(value * 100) / 100;
const TEN_THOUSANDTHS = 10_000;

export const parseDedicated = (eur: Feed, usd: Feed): ParsedProduct[] => {
  const dollars = new Map(
    usd.server.map((item) => [item.name, item.priceData]),
  );

  return eur.server.map((server) => {
    const { cpuData, details, priceData, product, variations } = server;
    const base = variations[0];
    const dollar = dollars.get(server.name);

    return {
      id: `dedicated:${slugify(server.name)}`,
      kind: 'dedicated',
      name: server.name,
      offers: Object.values(details.datacenter).map(({ datacenter }) => ({
        available: product.instantAvailable,
        deprecated: false,
        location: datacenter.toLowerCase(),
        // The feed's prices include the IPv4 address.
        priceHourly:
          Math.round(
            (priceData.hourPrice - priceData.ipPrice.Hourly) * TEN_THOUSANDTHS,
          ) / TEN_THOUSANDTHS,
        priceMonthly: cents(priceData.price - priceData.ipPrice.Monthly),
        priceMonthlyUsd:
          dollar === undefined
            ? null
            : cents(dollar.price - dollar.ipPrice.Monthly),
        recommended: false,
        setup: priceData.setupPrice,
        trafficPrice: null,
        trafficTb: null,
      })),
      specs: {
        category: product.category,
        configurations: variations.map(({ drive, ram }) =>
          [...ram, ...drive].map(describe).join(', '),
        ),
        cores: cpuData.cores,
        cpu: cleanName(cpuData.cpu),
        diskGb: base === undefined ? 0 : sum(base.drive),
        gpu: server.gpuData ? cleanName(server.gpuData.gpu) : null,
        ramGb: base === undefined ? 0 : sum(base.ram),
        storage: base?.drive.map(describe).join(', ') ?? '',
        threads: cpuData.threads ?? cpuData.cores,
        url: `https://www.hetzner.com/${product.detailLink}`,
      },
    };
  });
};

export const fetchDedicated = async () => {
  const [eur, usd] = await Promise.all([
    fetchJson(`${BASE}EUR.json`, dedicatedSchema),
    fetchJson(`${BASE}USD.json`, dedicatedSchema),
  ]);

  return { items: parseDedicated(eur.data, usd.data), raw: eur.raw };
};
