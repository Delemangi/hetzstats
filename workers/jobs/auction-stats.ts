import type { auctionStats } from '../db/schema.ts';
import type { AuctionRow } from './diff-auction.ts';

import { summarize } from '../../app/lib/statistics.ts';

const GB_PER_TB = 1_000;

const storageGb = (row: AuctionRow) => row.nvmeGb + row.sataGb + row.hddGb;

const mainStorage = (row: AuctionRow) => {
  if (row.hddGb > 0) {
    return 'hdd';
  }

  return row.nvmeGb > 0 ? 'nvme' : 'sata';
};

const DIMENSIONS: Record<string, (row: AuctionRow) => string> = {
  all: () => 'all',
  cpu: (row) => row.cpuSlug,
  gpu: (row) => (row.gpu === null ? 'without' : 'with'),
  location: (row) => row.location,
  ram: (row) => String(row.ramGb),
  storage: mainStorage,
  vendor: (row) => (row.cpu.startsWith('AMD') ? 'amd' : 'intel'),
};

export const aggregateAuction = (
  rows: AuctionRow[],
  hour: number,
): Array<typeof auctionStats.$inferInsert> =>
  Object.entries(DIMENSIONS).flatMap(([dimension, keyOf]) =>
    [...Map.groupBy(rows, keyOf)].map(([key, group]) => {
      const withStorage = group.filter((row) => storageGb(row) > 0);

      return {
        ...summarize(group.map(({ price }) => price)),
        dimension,
        hour,
        key,
        perRamGb: summarize(group.map(({ price, ramGb }) => price / ramGb))
          .median,
        perStorageTb:
          withStorage.length === 0
            ? null
            : summarize(
                withStorage.map(
                  (row) => (row.price / storageGb(row)) * GB_PER_TB,
                ),
              ).median,
      };
    }),
  );
