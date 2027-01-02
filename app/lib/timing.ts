import type { MarketServer } from './guidance.ts';

import { cpuSpec } from '../data/cpus.ts';
import { guide, MIN_PEERS, storageKinds } from './guidance.ts';
import { summarize } from './statistics.ts';

const MINUTE = 60;
const HOUR = 3_600;
const DAY = 86_400;
const HOURS_PER_DAY = 24;
const DAYS_PER_WEEK = 7;

// At least this much cheaper than every other server that could replace it.
export const BARGAIN_SHARE = 0.85;
const ABOVE_SHARE = 1.15;
// Something listed minutes ago may be gone before anyone can choose it.
const STANDING_AFTER = HOUR;
const SPAN = 6 * HOUR;

type Sized = Pick<
  MarketServer,
  | 'cpuCount'
  | 'cpuSlug'
  | 'gpu'
  | 'hddGb'
  | 'id'
  | 'nvmeGb'
  | 'ramGb'
  | 'sataGb'
>;

const withSize = <T extends Sized>(server: T) => ({
  cores: cpuSpec(server.cpuSlug, server.cpuCount)?.cores ?? null,
  server,
  ssdGb: server.nvmeGb + server.sataGb,
  totalGb: server.nvmeGb + server.sataGb + server.hddGb,
});

// The cheapest server on offer at a time that could be taken instead: one
// with the same CPU, at least as much memory and an SSD if this one has one,
// or one at least as large in cores, memory and drives, with drives at least
// as fast. Without the same-CPU case, an unusual mix of drives would only be
// compared with far larger servers and look cheaper than it is.
export const alternativeFinder = (market: MarketServer[]) => {
  const sized = market
    .map(withSize)
    .toSorted((a, b) => a.server.price - b.server.price);
  // Months of servers are searched for each new one, so only those that were
  // on offer around that time are looked at.
  const spans = new Map<number, typeof sized>();
  const around = (at: number) => {
    const span = Math.floor(at / SPAN);
    return spans.getOrInsertComputed(span, () =>
      sized.filter(
        ({ server: { firstSeen, leftAt } }) =>
          firstSeen < (span + 1) * SPAN &&
          (leftAt === null || leftAt > span * SPAN),
      ),
    );
  };

  return (target: Sized, at: number): null | number => {
    const wanted = withSize(target);
    const { cores } = wanted;

    // Which GPU a server has matters too much to call another one as good.
    return cores === null || target.gpu !== null
      ? null
      : (around(at).find(
          (other) =>
            other.server.id !== target.id &&
            other.server.firstSeen <= at &&
            (other.server.leftAt === null
              ? other.server.firstSeen <= at - STANDING_AFTER
              : other.server.leftAt > at &&
                other.server.leftAt - other.server.firstSeen >=
                  STANDING_AFTER) &&
            other.server.ramGb >= target.ramGb &&
            ((other.server.cpuSlug === target.cpuSlug &&
              other.server.cpuCount === target.cpuCount &&
              (wanted.ssdGb === 0 || other.ssdGb > 0)) ||
              (other.cores !== null &&
                other.cores >= cores &&
                other.server.nvmeGb >= target.nvmeGb &&
                other.ssdGb >= wanted.ssdGb &&
                other.totalGb >= wanted.totalGb)),
        )?.server.price ?? null);
  };
};

export type Level = 'above' | 'bargain' | 'usual';

const levelOf = (price: number, next: number): Level => {
  if (price <= next * BARGAIN_SHARE) {
    return 'bargain';
  }

  return price > next * ABOVE_SHARE ? 'above' : 'usual';
};

export const isBargain = (price: number, next: null | number) =>
  next !== null && levelOf(price, next) === 'bargain';

export const newestBargains = <
  T extends { firstSeen: number; isBargain: boolean },
>(
  servers: T[],
) =>
  servers
    .filter((server) => server.isBargain)
    .toSorted((a, b) => b.firstSeen - a.firstSeen);

export type Bargain = {
  cpu: string;
  firstSeen: number;
  id: number;
  leftAt: null | number;
  // Price of the cheapest comparable server at that time.
  next: number;
  price: number;
  ramGb: number;
  storage: string;
};

export const HORIZONS: Array<[label: string, seconds: number]> = [
  ['10 minutes', 10 * MINUTE],
  ['1 hour', HOUR],
  ['6 hours', 6 * HOUR],
  ['1 day', DAY],
];

export type LevelSpeed = {
  count: number;
  // Share that was gone after each horizon, null when too few were watched.
  gone: Array<null | number>;
  // Null while more than half are still on offer.
  halfLife: null | number;
  level: Level;
};

// Kaplan-Meier: servers still on offer count for as long as they were watched.
const speedOf = (
  level: Level,
  servers: MarketServer[],
  now: number,
): LevelSpeed => {
  const lives = servers
    .map(({ firstSeen, leftAt }) => ({
      isGone: leftAt !== null,
      life: (leftAt ?? now) - firstSeen,
    }))
    .toSorted((a, b) => a.life - b.life || Number(b.isGone) - Number(a.isGone));
  const longest = lives.at(-1)?.life ?? 0;
  const steps: Array<{ life: number; staying: number }> = [];
  let staying = 1;

  for (const [index, { isGone, life }] of lives.entries()) {
    if (!isGone) {
      continue;
    }

    staying *= 1 - 1 / (lives.length - index);
    steps.push({ life, staying });
  }

  const isEnough = servers.length >= MIN_PEERS;

  return {
    count: servers.length,
    gone: HORIZONS.map(([, seconds]) =>
      isEnough && longest >= seconds
        ? 1 - (steps.findLast(({ life }) => life <= seconds)?.staying ?? 1)
        : null,
    ),
    halfLife: isEnough
      ? (steps.find((step) => step.staying <= 1 / 2)?.life ?? null)
      : null,
    level,
  };
};

// Hetzner works in German time, and so do its listings.
const berlin = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  hourCycle: 'h23',
  timeZone: 'Europe/Berlin',
  weekday: 'short',
});
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const slotOf = (at: number) => {
  const parts = berlin.formatToParts(at * 1_000);
  const read = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? '';

  return {
    hour: Number(read('hour')),
    weekday: WEEKDAYS.indexOf(read('weekday')),
  };
};

export type Slot = { bargains: number; hours: number };

const emptyDay = () =>
  Array.from({ length: HOURS_PER_DAY }, (): Slot => ({
    bargains: 0,
    hours: 0,
  }));

// Bargains per hour of the week, with how often that hour was recorded.
const weekOf = (bargains: Bargain[], since: number, now: number) => {
  const week = Array.from({ length: DAYS_PER_WEEK }, () => emptyDay());
  const add = (at: number, change: (slot: Slot) => void) => {
    const { hour, weekday } = slotOf(at);
    const slot = week[weekday]?.[hour];

    if (slot !== undefined) {
      change(slot);
    }
  };

  for (let at = since; at < now; at += HOUR) {
    const share = Math.min(1, (now - at) / HOUR);

    add(at, (slot) => {
      slot.hours += share;
    });
  }

  for (const { firstSeen } of bargains) {
    add(firstSeen, (slot) => {
      slot.bargains += 1;
    });
  }

  return week;
};

const byHour = (week: Slot[][]) => {
  const total = emptyDay();

  for (const day of week) {
    for (const [hour, slot] of total.entries()) {
      slot.bargains += day[hour]?.bargains ?? 0;
      slot.hours += day[hour]?.hours ?? 0;
    }
  }

  return total;
};

// Hours of the day are compared once each was recorded on this many days.
export const DAYS_FOR_HOURS = 7;
export const BARGAINS_FOR_HOURS = 20;
const WINDOW = 3;

// The three hours in a row with the most bargains per day, once it is fair to
// name them.
export const bestHours = (hours: Slot[]) => {
  const total = hours.reduce((sum, { bargains }) => sum + bargains, 0);

  if (
    total < BARGAINS_FOR_HOURS ||
    hours.some((slot) => slot.hours < DAYS_FOR_HOURS - 1)
  ) {
    return null;
  }

  const rates = hours.map((slot) => slot.bargains / slot.hours);
  const windows = rates.map((_, from) => ({
    from,
    share:
      Array.from(
        { length: WINDOW },
        (__, step) => rates[(from + step) % HOURS_PER_DAY] ?? 0,
      ).reduce((sum, rate) => sum + rate, 0) /
      rates.reduce((sum, rate) => sum + rate, 0),
    to: (from + WINDOW) % HOURS_PER_DAY,
  }));

  return windows.toSorted((a, b) => b.share - a.share)[0] ?? null;
};

export type Timing = ReturnType<typeof analyzeTiming>;

// When the auction is worth watching, from every server seen arriving.
export const analyzeTiming = (
  market: MarketServer[],
  since: number,
  now: number,
) => {
  const alternativeTo = alternativeFinder(market);
  const arrivals: Array<{
    level: Level;
    next: number;
    server: MarketServer;
  }> = [];

  // Servers on offer when recording began have an unknown start.
  for (const server of market) {
    const next =
      server.firstSeen > since ? alternativeTo(server, server.firstSeen) : null;

    if (next === null) {
      continue;
    }

    const level = levelOf(server.firstPrice, next);
    // As in the live list: no bargain when servers like it usually cost
    // less than its first price.
    const isDear =
      level === 'bargain' &&
      guide({ ...server, price: server.firstPrice }, market, since)?.verdict ===
        'high';

    arrivals.push({ level: isDear ? 'usual' : level, next, server });
  }

  const bargains = arrivals
    .filter(({ level }) => level === 'bargain')
    .map(({ next, server }): Bargain => ({
      cpu: server.cpu,
      firstSeen: server.firstSeen,
      id: server.id,
      leftAt: server.leftAt,
      next,
      price: server.firstPrice,
      ramGb: server.ramGb,
      storage: storageKinds(server),
    }))
    .toSorted((a, b) => b.firstSeen - a.firstSeen);
  const dropped = market.filter((server) => server.drops > 0);
  const watchedDays =
    market.reduce(
      (sum, { firstSeen, leftAt }) => sum + (leftAt ?? now) - firstSeen,
      0,
    ) / DAY;
  const week = weekOf(bargains, since, now);

  return {
    bargains,
    // What waiting saves: the average fall of one server in a day.
    drop:
      dropped.length < MIN_PEERS
        ? null
        : {
            count: dropped.length,
            perDay:
              dropped.reduce(
                (sum, { firstPrice, price }) => sum + firstPrice - price,
                0,
              ) / watchedDays,
          },
    hours: byHour(week),
    judged: arrivals.length,
    recorded: now - since,
    // Share by which bargains undercut the next comparable server.
    saving:
      bargains.length < MIN_PEERS
        ? null
        : summarize(bargains.map(({ next, price }) => 1 - price / next)).median,
    speeds: (['bargain', 'usual', 'above'] as const).map((level) =>
      speedOf(
        level,
        arrivals
          .filter((arrival) => arrival.level === level)
          .map(({ server }) => server),
        now,
      ),
    ),
    week,
  };
};
