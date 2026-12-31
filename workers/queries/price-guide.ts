import type { MarketServer, Verdict } from '../../app/lib/guidance.ts';
import type { Summary } from '../../app/lib/statistics.ts';

import { judge, MIN_PEERS } from '../../app/lib/guidance.ts';
import { summarize } from '../../app/lib/statistics.ts';

export type PriceGuideRow = {
  cpu: string;
  cpuSlug: string;
  // Cheapest matching server on offer now.
  current: null | { id: number; price: number; verdict: Verdict };
  onOffer: number;
  ramGb: number;
  summary: Summary;
};

const toRow = (group: [MarketServer, ...MarketServer[]]): PriceGuideRow => {
  const [first] = group;
  const left = group.filter(({ leftAt }) => leftAt !== null);
  const active = group
    .filter(({ leftAt }) => leftAt === null)
    .toSorted((a, b) => a.price - b.price);
  // Prices at which servers left say more than prices nobody took.
  const summary = summarize(
    (left.length >= MIN_PEERS ? left : group).map(({ price }) => price),
  );
  const [cheapest] = active;

  return {
    cpu: first.cpu,
    cpuSlug: first.cpuSlug,
    current:
      cheapest === undefined
        ? null
        : {
            id: cheapest.id,
            price: cheapest.price,
            verdict: judge(cheapest.price, summary),
          },
    onOffer: active.length,
    ramGb: first.ramGb,
    summary,
  };
};

// The usual price of every CPU and RAM size seen often enough.
export const buildPriceGuide = (market: MarketServer[]): PriceGuideRow[] =>
  Map.groupBy(market, (server) => `${server.cpuSlug}|${server.ramGb}`)
    .values()
    .filter((group) => group.length >= MIN_PEERS)
    // Safe after the length check above.
    .map((group) => toRow(group as [MarketServer, ...MarketServer[]]))
    .toArray()
    .toSorted((a, b) => a.summary.median - b.summary.median);
