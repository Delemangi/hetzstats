import type { RentalOption } from './cost.ts';

import { totalCost } from './cost.ts';

export type Kind = RentalOption['kind'];

export type Need = {
  cores: number;
  disk: number;
  months: number;
  ram: number;
};

export const KINDS: Kind[] = ['Cloud', 'Dedicated', 'Auction'];

export const kindColor = (kind: Kind) => `var(--kind-${kind.toLowerCase()})`;

// An unknown core count is kept rather than silently dropped.
export const meetsNeed = (
  option: Pick<RentalOption, 'cores' | 'diskGb' | 'ramGb'>,
  { cores, disk, ram }: Pick<Need, 'cores' | 'disk' | 'ram'>,
) =>
  (option.cores === null || option.cores >= cores) &&
  option.ramGb >= ram &&
  option.diskGb >= disk;

export const rankByCost = (
  options: RentalOption[],
  need: Need,
  hasIpv4: boolean,
) =>
  options
    .filter((option) => meetsNeed(option, need))
    .toSorted(
      (a, b) =>
        totalCost(a, need.months, hasIpv4) - totalCost(b, need.months, hasIpv4),
    );

export type MemoryTier = {
  best: Partial<Record<Kind, RentalOption>>;
  ramGb: number;
  winner: Kind | null;
};

// The cheapest offer of each kind with at least that much memory, by the
// average monthly cost over a year, setup fee included.
export const cheapestByMemory = (
  options: RentalOption[],
  tiers: number[],
  months: number,
  hasIpv4: boolean,
): MemoryTier[] =>
  tiers.map((ramGb) => {
    const ranked = rankByCost(
      options,
      { cores: 0, disk: 0, months, ram: ramGb },
      hasIpv4,
    );
    const best: MemoryTier['best'] = {};

    for (const option of ranked) {
      best[option.kind] ??= option;
    }

    return { best, ramGb, winner: ranked[0]?.kind ?? null };
  });

export type NeedTier = {
  best: Partial<Record<Kind, RentalOption>>;
  label: string;
  size: Size;
  winner: Kind | null;
};

export type Size = Pick<Need, 'cores' | 'disk' | 'ram'>;

// The cheapest server of each kind for a list of common needs.
export const cheapestByNeed = (
  options: RentalOption[],
  needs: Array<[label: string, size: Size]>,
  months: number,
  hasIpv4: boolean,
): NeedTier[] =>
  needs.map(([label, size]) => {
    const ranked = rankByCost(options, { ...size, months }, hasIpv4);
    const best: NeedTier['best'] = {};

    for (const option of ranked) {
      best[option.kind] ??= option;
    }

    return { best, label, size, winner: ranked[0]?.kind ?? null };
  });

const STEPS_PER_DECADE = [1, 1.5, 2, 3, 5, 7];

// Counts per price band. Bands widen with the price, as prices do.
export const priceBands = (prices: number[]) => {
  if (prices.length === 0) {
    return [];
  }

  const low = Math.min(...prices);
  const high = Math.max(...prices);
  const edges: number[] = [];

  for (
    let power = 10 ** Math.floor(Math.log10(low));
    power <= high;
    power *= 10
  ) {
    edges.push(...STEPS_PER_DECADE.map((step) => step * power));
  }

  const first = Math.max(
    0,
    edges.findLastIndex((edge) => edge <= low),
  );

  return edges
    .slice(first)
    .filter((edge) => edge <= high)
    .map((from, index, all) => {
      const to = all[index + 1] ?? edges[first + index + 1] ?? from * 2;

      return {
        count: prices.filter((price) => price >= from && price < to).length,
        from,
        to,
      };
    });
};

const HOUR = 3_600;

// How many servers get cheaper in each of the next hours.
export const dropsPerHour = (
  drops: Array<null | number>,
  now: number,
  hours: number,
) =>
  Array.from({ length: hours }, (_, index) => {
    // Whole hours of the clock, so a bar is the hour its label names. The
    // first one is what is left of the current hour.
    const from = Math.floor(now / HOUR) * HOUR + index * HOUR;

    return {
      at: from,
      count: drops.filter(
        (at) => at !== null && at >= Math.max(from, now) && at < from + HOUR,
      ).length,
    };
  });

const ALTERNATIVES = 6;

// The cheapest servers that could replace a product, without itself.
export const alternativesTo = (
  options: RentalOption[],
  href: string,
  specs: { cores?: number; diskGb?: number; ramGb?: number },
) => {
  const need: Need = {
    cores: specs.cores ?? 0,
    disk: specs.diskGb ?? 0,
    months: 12,
    ram: specs.ramGb ?? 0,
  };

  return {
    need,
    options: rankByCost(options, need, false)
      // The same product costs different amounts in different locations.
      .filter(
        (option, index, all) =>
          option.href !== href &&
          all.findIndex((other) => other.href === option.href) === index,
      )
      .slice(0, ALTERNATIVES),
  };
};
