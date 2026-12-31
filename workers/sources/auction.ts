import { z } from 'zod';

import type { AuctionListing } from './types.ts';

import { fetchJson } from './fetch-json.ts';
import { cleanName } from './text.ts';

const URL_AUCTION =
  'https://www.hetzner.com/_resources/app/data/app/live_data_sb.json';

// 'FSN1-DC8' is in 'fsn1'.
export const locationOf = (datacenter: string) => {
  const dash = datacenter.indexOf('-');

  return (dash === -1 ? datacenter : datacenter.slice(0, dash)).toLowerCase();
};

const money = z.object({ EUR: z.number(), USD: z.number() });

export const auctionSchema = z.object({
  server: z.array(
    z.object({
      Details: z.object({
        Bandwidth: z.number(),
        Datacenter: z.object({ Name: z.string() }),
        Information: z.array(z.string()).default([]),
        Specials: z.array(z.string()).default([]),
      }),
      Hardware: z.object({
        CPU: z.object({ CoreCount: z.number(), Name: z.string() }),
        RAM: z.object({ ecc: z.boolean().default(false), Size: z.number() }),
        Storage: z.object({
          Details: z.object({
            hdd: z.array(z.number()).default([]),
            nvme: z.array(z.number()).default([]),
            sata: z.array(z.number()).default([]),
          }),
        }),
      }),
      Id: z.number().int(),
      IPPrices: z.object({ monthly: money }).optional(),
      Prices: z.object({
        fixed: z.boolean(),
        monthly: money,
        setup: money,
      }),
      Timer: z.object({ ReduceNextTimestamp: z.number() }).optional(),
    }),
  ),
});

export const GPU_PREFIX = /^GPU\s*-\s*/u;
const IPV4_FALLBACK = 1.7;

export const parseAuction = (
  feed: z.infer<typeof auctionSchema>,
): AuctionListing[] =>
  feed.server
    // Hetzner briefly lists servers with a price of 0; they are not on offer.
    .filter((server) => server.Prices.monthly.EUR > 0)
    .map((server) => {
      const { Details, Hardware, Prices } = server;
      const gpu = Details.Information.find((line) => GPU_PREFIX.test(line));
      const nextDrop = server.Timer?.ReduceNextTimestamp ?? 0;

      return {
        bandwidth: Details.Bandwidth,
        cpu: cleanName(Hardware.CPU.Name),
        cpuCount: Hardware.CPU.CoreCount,
        datacenter: Details.Datacenter.Name,
        ecc: Hardware.RAM.ecc,
        fixed: Prices.fixed,
        gpu: gpu === undefined ? null : gpu.replace(GPU_PREFIX, ''),
        hdd: Hardware.Storage.Details.hdd,
        id: server.Id,
        inic: Details.Specials.includes('iNIC'),
        ipv4Price: server.IPPrices?.monthly.EUR ?? IPV4_FALLBACK,
        location: locationOf(Details.Datacenter.Name),
        nextDropAt: Prices.fixed || nextDrop <= 0 ? null : nextDrop,
        nvme: Hardware.Storage.Details.nvme,
        price: Prices.monthly.EUR,
        priceUsd: Prices.monthly.USD,
        ramGb: Hardware.RAM.Size,
        sata: Hardware.Storage.Details.sata,
        setup: Prices.setup.EUR,
      };
    });

export const fetchAuction = async () => {
  const { data, raw } = await fetchJson(URL_AUCTION, auctionSchema);

  return { items: parseAuction(data), raw };
};
