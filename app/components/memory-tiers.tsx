import { Link } from 'react-router';

import type { RentalOption } from '@/lib/cost.ts';
import type { MemoryTier } from '@/lib/market.ts';

import { formatGb } from '@/lib/format.ts';
import { kindColor, KINDS } from '@/lib/market.ts';

import { Price } from './price.tsx';

const Cell = ({
  isWinner,
  months,
  option,
}: {
  isWinner: boolean;
  months: number;
  option: RentalOption | undefined;
}) =>
  option === undefined ? (
    <span className="text-muted">None in stock</span>
  ) : (
    <Link
      className="group block"
      to={option.href}
    >
      <span
        className={`narrow text-xl font-bold ${isWinner ? 'rounded-xs bg-tag px-1.5 py-0.5 text-tag-ink' : ''}`}
      >
        <Price
          ipv4={option.ipv4}
          net={option.monthly + option.setup / months}
        />
      </span>
      <span className="narrow mt-1.5 block text-sm text-muted group-hover:underline">
        {option.name}, {option.cores ?? '?'}{' '}
        {option.kind === 'Cloud' ? 'vCPU' : 'cores'}, {option.storage}
      </span>
    </Link>
  );

// Which kind of server is cheapest for a given amount of memory.
export const MemoryTiers = ({
  months,
  tiers,
}: {
  months: number;
  tiers: MemoryTier[];
}) => (
  <div className="table-scroll">
    <table className="min-w-2xl">
      <thead>
        <tr>
          <th scope="col">Memory</th>
          {KINDS.map((kind) => (
            <th
              key={kind}
              scope="col"
            >
              <span className="inline-flex items-center gap-2">
                <span
                  className="size-2.5 rounded-full"
                  style={{ background: kindColor(kind) }}
                />
                {kind}
              </span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {tiers.map(({ best, ramGb, winner }) => (
          <tr key={ramGb}>
            <th
              className="whitespace-nowrap"
              scope="row"
            >
              <strong className="narrow text-lg">{formatGb(ramGb)}</strong>{' '}
              <span className="text-muted">or more</span>
            </th>
            {KINDS.map((kind) => (
              <td key={kind}>
                <Cell
                  isWinner={winner === kind}
                  months={months}
                  option={best[kind]}
                />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);
