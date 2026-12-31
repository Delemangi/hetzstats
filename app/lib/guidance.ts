import type { Summary } from './statistics.ts';

import { cpuSpec } from '../data/cpus.ts';
import { summarize } from './statistics.ts';

export type Guidance = {
  basis: string;
  // Percent above or below the usual (median) price; negative is cheaper.
  difference: number;
  exits: ExitPattern | null;
  isFromExits: boolean;
  // False when the peers only have the same number of cores.
  isSameCpu: boolean;
  summary: Summary;
  verdict: Verdict;
};

export type MarketServer = {
  configKey: string;
  cpu: string;
  cpuCount: number;
  cpuSlug: string;
  drops: number;
  firstPrice: number;
  firstSeen: number;
  gpu: null | string;
  hddGb: number;
  id: number;
  leftAt: null | number;
  nvmeGb: number;
  price: number;
  ramGb: number;
  sataGb: number;
};

export type Verdict = 'good' | 'high' | 'usual';

type ExitPattern = {
  count: number;
  medianDiscount: number;
  medianDrops: number;
  medianHours: number;
};

// Below this many servers a median says more about luck than about price.
export const MIN_PEERS = 6;
const GOOD_SHARE = 0.95;
const USUAL_TOLERANCE = 1.05;
const SECONDS_PER_HOUR = 3_600;

export const mainStorage = (
  server: Pick<MarketServer, 'hddGb' | 'nvmeGb' | 'sataGb'>,
) => {
  if (server.hddGb > 0) {
    return 'HDD';
  }

  return server.nvmeGb > 0 ? 'NVMe' : 'SATA SSD';
};

const coresOf = ({ cpuSlug }: MarketServer) =>
  cpuSpec(cpuSlug, 1)?.cores ?? null;

type Tier = {
  describe: (server: MarketServer) => string;
  isSameCpu: boolean;
  matches: (server: MarketServer, peer: MarketServer) => boolean;
};

// From most to least alike. The first tier with enough servers wins.
const TIERS: Tier[] = [
  {
    describe: () => 'the same configuration',
    isSameCpu: true,
    matches: (server, peer) => server.configKey === peer.configKey,
  },
  {
    describe: (server) =>
      `${server.cpu}, ${server.ramGb} GB RAM, ${mainStorage(server)}`,
    isSameCpu: true,
    matches: (server, peer) =>
      server.cpuSlug === peer.cpuSlug &&
      server.ramGb === peer.ramGb &&
      mainStorage(server) === mainStorage(peer),
  },
  {
    describe: (server) => `${server.cpu}, ${server.ramGb} GB RAM`,
    isSameCpu: true,
    matches: (server, peer) =>
      server.cpuSlug === peer.cpuSlug && server.ramGb === peer.ramGb,
  },
  {
    // Prices differ far too much between CPUs to compare without a core count.
    describe: (server) =>
      `any ${coresOf(server)}-core CPU, ${server.ramGb} GB RAM, ${mainStorage(server)}`,
    isSameCpu: false,
    matches: (server, peer) =>
      coresOf(server) !== null &&
      coresOf(server) === coresOf(peer) &&
      server.ramGb === peer.ramGb &&
      mainStorage(server) === mainStorage(peer),
  },
];

// In the cheapest quarter, and by more than a euro or two.
export const goodPrice = ({ median, p25 }: Summary) =>
  Math.min(p25, median * GOOD_SHARE);

export const judge = (price: number, summary: Summary): Verdict => {
  if (price <= goodPrice(summary)) {
    return 'good';
  }

  return price <= summary.median * USUAL_TOLERANCE ? 'usual' : 'high';
};

const exitPattern = (
  peers: MarketServer[],
  trackingSince: number,
): ExitPattern | null => {
  // Servers already on offer when tracking began have an unknown history.
  const complete = peers.filter(
    (peer) => peer.leftAt !== null && peer.firstSeen > trackingSince,
  );

  if (complete.length < MIN_PEERS) {
    return null;
  }

  const median = (pick: (peer: MarketServer) => number) =>
    summarize(complete.map(pick)).median;

  return {
    count: complete.length,
    medianDiscount: median((peer) => 1 - peer.price / peer.firstPrice),
    medianDrops: median((peer) => peer.drops),
    medianHours: median(
      (peer) => ((peer.leftAt ?? 0) - peer.firstSeen) / SECONDS_PER_HOUR,
    ),
  };
};

// Compares a server with similar ones from the last 90 days. The price at
// which servers left is the best sign of what people pay, so those are used
// alone once there are enough of them.
export const guide = (
  server: MarketServer,
  market: MarketServer[],
  trackingSince: number,
): Guidance | null => {
  for (const tier of TIERS) {
    const peers = market.filter(
      (peer) => peer.id !== server.id && tier.matches(server, peer),
    );

    if (peers.length >= MIN_PEERS) {
      const left = peers.filter(({ leftAt }) => leftAt !== null);
      const isFromExits = left.length >= MIN_PEERS;
      const summary = summarize(
        (isFromExits ? left : peers).map(({ price }) => price),
      );

      return {
        basis: tier.describe(server),
        difference: (server.price / summary.median - 1) * 100,
        exits: exitPattern(peers, trackingSince),
        isFromExits,
        isSameCpu: tier.isSameCpu,
        summary,
        verdict: judge(server.price, summary),
      };
    }
  }

  return null;
};
