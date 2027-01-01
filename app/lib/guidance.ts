import type { Summary } from './statistics.ts';

import { cpuSpec } from '../data/cpus.ts';
import { summarize } from './statistics.ts';

export type Guidance = {
  basis: string;
  // Set when the price is compared with this many days of the same
  // configuration, instead of with similar servers.
  days: null | number;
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
  // Null until enough servers were timed to the minute.
  medianHours: null | number;
};

// Below this many servers a median says more about luck than about price.
export const MIN_PEERS = 6;
const GOOD_SHARE = 0.95;
const FAR_BELOW = 0.85;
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

const SECONDS_PER_DAY = 86_400;

// A listing that was gone within the hour was an exception, not what this
// kind of server usually costs. Older records only know the day a server
// appeared, so one of those has to outlast that day by an hour to count:
// most of them were gone within minutes, at prices nobody can plan on.
export const stoodLong = ({
  firstSeen,
  leftAt,
}: Pick<MarketServer, 'firstSeen' | 'leftAt'>) =>
  leftAt === null ||
  leftAt - firstSeen >=
    SECONDS_PER_HOUR +
      (firstSeen % SECONDS_PER_DAY === 0 ? SECONDS_PER_DAY : 0);

// The servers a usual price is taken from. `peers` must have stood long.
export const pricedPeers = <T extends MarketServer>(peers: T[]) => {
  const left = peers.filter(({ leftAt }) => leftAt !== null);
  // Prices at which servers left say more than prices nobody took.
  const isFromExits = left.length >= MIN_PEERS;

  return { isFromExits, priced: isFromExits ? left : peers };
};

// All drive types of a server in words, for labels.
export const storageKinds = (
  server: Pick<MarketServer, 'hddGb' | 'nvmeGb' | 'sataGb'>,
) =>
  [
    server.nvmeGb > 0 ? 'NVMe' : '',
    server.sataGb > 0 ? 'SATA SSD' : '',
    server.hddGb > 0 ? 'HDD' : '',
  ]
    .filter((kind) => kind !== '')
    .join(' and ');

// Servers are grouped by whether they have hard drives, then by SSD type.
const driveGroup = (server: MarketServer) => {
  const main = mainStorage(server);

  return main === 'HDD' ? 'with HDD' : `${main} only`;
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
      `${server.cpu}, ${server.ramGb} GB RAM, ${driveGroup(server)}`,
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

// In the cheapest quarter, and by more than a euro or two. Far below the
// median is good too: where prices fall into a cheap and a dear group, the
// cheapest quarter alone would ask for a record low.
export const goodPrice = ({ median, p25 }: Summary) =>
  Math.max(Math.min(p25, median * GOOD_SHARE), median * FAR_BELOW);

export const judge = (price: number, summary: Summary): Verdict => {
  if (price <= goodPrice(summary)) {
    return 'good';
  }

  return price <= summary.median * USUAL_TOLERANCE ? 'usual' : 'high';
};

const DAY = 86_400;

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
  // Older records only know the day a server appeared, which says too
  // little about how many hours it lasted.
  const timed = complete.filter(({ firstSeen }) => firstSeen % DAY !== 0);

  return {
    count: complete.length,
    medianDiscount: median((peer) => 1 - peer.price / peer.firstPrice),
    medianDrops: median((peer) => peer.drops),
    medianHours:
      timed.length < MIN_PEERS
        ? null
        : summarize(
            timed.map(
              (peer) =>
                ((peer.leftAt ?? 0) - peer.firstSeen) / SECONDS_PER_HOUR,
            ),
          ).median,
  };
};

export type DailyLow = { day: number; lowest: number };

// A week of days says more than a handful of similar servers.
const MIN_DAYS = 7;
const RECENT_DAYS = 30;
const BUCKET_DAYS = 1;
const BUCKETS = 30;

// What a configuration cost at least on each of the last 30 days, taken
// from the servers that stayed on offer. A record of every day's lowest
// price would include the ones that were gone within minutes, and against
// those a server that stays looks dear. Servers are known by their last
// price, which may be less than they cost on the day, so the recorded low
// of the day counts where it is higher: both are at most the true figure.
export const standingLows = (
  peers: Array<Pick<MarketServer, 'firstSeen' | 'leftAt' | 'price'>>,
  recorded: DailyLow[],
  now: number,
): DailyLow[] => {
  const today = now - (now % DAY);
  const standing = peers.filter(stoodLong);
  const recordedOn = new Map(recorded.map(({ day, lowest }) => [day, lowest]));

  return Array.from({ length: RECENT_DAYS }, (_, index) => {
    const day = today - (RECENT_DAYS - 1 - index) * DAY;
    const lowest = Math.min(
      ...standing
        .filter(
          ({ firstSeen, leftAt }) =>
            firstSeen < day + DAY && (leftAt === null || leftAt >= day),
        )
        .map(({ price }) => price),
    );

    return { day, lowest: Math.max(lowest, recordedOn.get(day) ?? lowest) };
  }).filter(({ lowest }) => Number.isFinite(lowest));
};

// Compares a price with what the same configuration cost at least on each
// of the last 30 days it was on offer.
export const guideFromDays = (
  price: number,
  lows: DailyLow[],
  similar: Guidance | null,
): Guidance | null => {
  // What it cost lately is what a buyer can get. Over a whole quarter prices
  // drift, and nearly everything would be above or below usual at once.
  const newest = Math.max(...lows.map(({ day }) => day));
  const recent = lows.filter(({ day }) => day > newest - RECENT_DAYS * DAY);

  if (recent.length < MIN_DAYS) {
    return similar;
  }

  const summary = summarize(recent.map(({ lowest }) => lowest));

  return {
    basis: 'the same configuration',
    days: recent.length,
    difference: (price / summary.median - 1) * 100,
    exits: similar?.exits ?? null,
    isFromExits: false,
    isSameCpu: true,
    summary,
    verdict: judge(price, summary),
  };
};

// Thirty days as thirty points for a small chart, ending at today's price.
export const toTrend = (lows: DailyLow[], price: number, now: number) => {
  const today = Math.floor(now / DAY);
  const buckets = new Map<number, number>();

  for (const { day, lowest } of lows) {
    const index = BUCKETS - 1 - Math.floor((today - day / DAY) / BUCKET_DAYS);

    buckets.set(index, Math.min(buckets.get(index) ?? Infinity, lowest));
  }

  buckets.set(BUCKETS - 1, price);

  return Array.from(
    { length: BUCKETS },
    (_, index) => buckets.get(index) ?? null,
  );
};

// Compares a server with similar ones from the last 30 days. The price at
// which servers left is the best sign of what people pay, so those are used
// alone once there are enough of them.
export const guide = (
  server: MarketServer,
  market: MarketServer[],
  trackingSince: number,
): Guidance | null => {
  for (const tier of TIERS) {
    const peers = market.filter(
      (peer) =>
        peer.id !== server.id && stoodLong(peer) && tier.matches(server, peer),
    );

    if (peers.length >= MIN_PEERS) {
      const { isFromExits, priced } = pricedPeers(peers);
      const summary = summarize(priced.map(({ price }) => price));

      return {
        basis: tier.describe(server),
        days: null,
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
