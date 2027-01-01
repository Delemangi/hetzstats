import type { JudgedServer } from '~/queries/auction.ts';

import { cpuSpec } from '../data/cpus.ts';
import { totalStorage } from './auction-filter.ts';
import { drivesOf } from './drives.ts';
import { summarize } from './statistics.ts';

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

export type Band = {
  // Null for the first band, which has no lower end.
  from: null | number;
  // Null for the last band, which has no upper end.
  to: null | number;
  units: RackUnit[];
};

const EDGES = [60, 80, 90, 100, 125, 150, 200, 300, 500];

// Sorts servers into cabinets by what they cost, cheapest first in each. The
// bands are narrow where most of the auction sits.
export const toBands = (
  units: RackUnit[],
  priceOf: (unit: RackUnit) => number,
): Band[] => {
  const bands = [null, ...EDGES].map((from, index): Band => ({
    from,
    to: EDGES[index] ?? null,
    units: [],
  }));

  const cheapestFirst = units.toSorted((a, b) => priceOf(a) - priceOf(b));

  for (const unit of cheapestFirst) {
    const price = priceOf(unit);

    bands[EDGES.filter((edge) => edge <= price).length]?.units.push(unit);
  }

  return bands;
};

// A server that has left the auction, as far as an empty cabinet needs it.
export type Exit = {
  ipv4: number;
  price: number;
  // Seconds it was on offer. Null when only the day it was listed is known.
  stayed: null | number;
};

const DAY = 86_400;

export const toExit = (server: {
  firstSeen: number;
  ipv4Price: number;
  leftAt: null | number;
  price: number;
}): Exit => ({
  ipv4: server.ipv4Price,
  price: server.price,
  stayed:
    server.leftAt === null || server.firstSeen % DAY === 0
      ? null
      : server.leftAt - server.firstSeen,
});

const MIN_STAYS = 3;

// What came and went in a price band: how many, and how long half of them
// lasted. Too few timed ones say nothing about speed.
export const pastOf = (
  band: Band,
  exits: Exit[],
  priceOf: (exit: Exit) => number,
) => {
  const inBand = exits.filter((exit) => {
    const price = priceOf(exit);

    return (
      (band.from === null || price >= band.from) &&
      (band.to === null || price < band.to)
    );
  });
  const stays = inBand.flatMap(({ stayed }) => stayed ?? []);

  return {
    count: inBand.length,
    halfGoneIn: stays.length < MIN_STAYS ? null : summarize(stays).median,
  };
};
