import type { AuctionServer } from '~/queries/auction.ts';

import { formatDrives } from './format.ts';

export const drivesOf = (
  server: Pick<AuctionServer, 'hdd' | 'nvme' | 'sata'>,
) =>
  [
    server.nvme.length > 0 && `${formatDrives(server.nvme)} NVMe`,
    server.sata.length > 0 && `${formatDrives(server.sata)} SATA SSD`,
    server.hdd.length > 0 && `${formatDrives(server.hdd)} HDD`,
  ]
    .filter((text) => text !== false)
    .join(', ');
