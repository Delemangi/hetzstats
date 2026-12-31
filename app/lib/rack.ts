import type { JudgedServer } from '~/queries/auction.ts';

import { cpuSpec } from '../data/cpus.ts';
import { totalStorage } from './auction-filter.ts';
import { drivesOf } from './drives.ts';

// One server in the rack on the front page, with only what it draws or says.
export type RackUnit = {
  cores: null | number;
  cpu: string;
  datacenter: string;
  difference: null | number;
  diskGb: number;
  drives: string;
  hdd: number;
  id: number;
  ipv4: number;
  isBargain: boolean;
  // Null when it was on offer before recording began.
  listedAt: null | number;
  location: string;
  nextPrice: null | number;
  price: number;
  ramGb: number;
  ssd: number;
  verdict: 'good' | 'high' | 'usual' | null;
};

export const toRackUnit = (server: JudgedServer): RackUnit => ({
  cores: cpuSpec(server.cpuSlug, server.cpuCount)?.cores ?? null,
  cpu: server.cpu,
  datacenter: server.datacenter,
  difference: server.guidance?.difference ?? null,
  diskGb: totalStorage(server),
  drives: drivesOf(server),
  hdd: server.hdd.length,
  id: server.id,
  ipv4: server.ipv4Price,
  isBargain: server.isBargain,
  listedAt: server.isAgeKnown ? server.firstSeen : null,
  location: server.location,
  nextPrice: server.nextPrice,
  price: server.price,
  ramGb: server.ramGb,
  ssd: server.nvme.length + server.sata.length,
  verdict: server.guidance?.verdict ?? null,
});

export type Rack = {
  // Only on the first rack of a location.
  count: null | number;
  location: string;
  units: RackUnit[];
};

const LOWEST = 12;

const fitHeight = (racksAt: (height: number) => number, limit: number) => {
  let height = LOWEST;

  while (racksAt(height) > limit) {
    height += 1;
  }

  return height;
};

// Fills racks from the top, one location after the other, largest first. They
// are as tall as it takes to stand in one row of at most `limit`.
export const toRacks = (units: RackUnit[], limit: number) => {
  const groups = [...Map.groupBy(units, ({ location }) => location)].toSorted(
    ([, a], [, b]) => b.length - a.length,
  );
  const racksAt = (slots: number) =>
    groups.reduce((sum, [, group]) => sum + Math.ceil(group.length / slots), 0);
  const height = groups.length > limit ? LOWEST : fitHeight(racksAt, limit);
  const racks = groups.flatMap(([location, group]): Rack[] =>
    Array.from({ length: Math.ceil(group.length / height) }, (_, index) => ({
      count: index === 0 ? group.length : null,
      location,
      units: group.slice(index * height, (index + 1) * height),
    })),
  );

  return { height, racks };
};
