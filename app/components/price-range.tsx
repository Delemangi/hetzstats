import type { Summary } from '@/lib/statistics.ts';

import { goodPrice } from '@/lib/guidance.ts';

import { Price } from './price.tsx';

const PERCENT = 100;

// Where a price sits between the lowest and highest seen for its peers.
export const PriceRange = ({
  ipv4 = 0,
  price,
  summary,
}: {
  ipv4?: number;
  price: number;
  summary: Summary;
}) => {
  const low = Math.min(summary.min, price);
  const span = Math.max(summary.max, price) - low || 1;
  const at = (value: number) => `${((value - low) / span) * PERCENT}%`;

  return (
    <div>
      <div className="relative mt-3 h-6">
        <span className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-line" />
        <span
          className="absolute top-1/2 h-1.5 -translate-y-1/2 bg-muted"
          style={{
            left: at(summary.p25),
            width: `${((summary.p75 - summary.p25) / span) * PERCENT}%`,
          }}
        />
        <span
          className="absolute top-0 h-6 w-0.5 -translate-x-1/2 bg-muted"
          style={{ left: at(summary.median) }}
        />
        <span
          className="absolute top-1/2 size-4 -translate-1/2 rounded-full bg-ink ring-4 ring-surface"
          style={{ left: at(price) }}
        />
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
        <div>
          <dt className="text-muted">Lowest seen</dt>
          <dd className="font-semibold">
            <Price
              ipv4={ipv4}
              net={summary.min}
            />
          </dd>
        </div>
        <div>
          <dt className="text-muted">Usual price</dt>
          <dd className="font-semibold">
            <Price
              ipv4={ipv4}
              net={summary.median}
            />
          </dd>
        </div>
        <div>
          <dt className="text-muted">Good below</dt>
          <dd className="font-semibold">
            <Price
              ipv4={ipv4}
              net={goodPrice(summary)}
            />
          </dd>
        </div>
      </dl>
    </div>
  );
};
