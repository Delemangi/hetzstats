import type { ReactNode } from 'react';

import { Link } from 'react-router';

import type { RentalOption } from '@/lib/cost.ts';
import type { Kind, MemoryTier } from '@/lib/market.ts';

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
    <span className="text-muted">None that large</span>
  ) : (
    <Link
      className="group block"
      to={option.href}
    >
      <span className={`text-lg font-medium ${isWinner ? 'best' : ''}`}>
        <Price
          ipv4={option.ipv4}
          net={option.monthly + option.setup / months}
        />
      </span>
      <span className="narrow mt-1 block text-sm text-muted group-hover:underline">
        {option.name}, {option.cores ?? '?'}{' '}
        {option.kind === 'Cloud' ? 'vCPU' : 'cores'}, {option.storage}
      </span>
    </Link>
  );

type Row = {
  best: Partial<Record<RentalOption['kind'], RentalOption>>;
  key: string;
  label: ReactNode;
  winner: null | RentalOption['kind'];
};

// The cheapest server of each kind, one row per need.
export const KindTable = ({
  heading,
  kinds = KINDS,
  months,
  rows,
}: {
  heading: string;
  // Left to right. The first stays in view on a phone.
  kinds?: Kind[];
  months: number;
  rows: Row[];
}) => (
  <div className="table-scroll">
    <table className="min-w-2xl">
      <thead>
        <tr>
          <th scope="col">{heading}</th>
          {kinds.map((kind) => (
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
        {rows.map(({ best, key, label, winner }) => (
          <tr key={key}>
            <th
              className="whitespace-nowrap"
              scope="row"
            >
              {label}
            </th>
            {kinds.map((kind) => (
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

// Which kind of server is cheapest for a given amount of memory.
export const MemoryTiers = ({
  months,
  tiers,
}: {
  months: number;
  tiers: MemoryTier[];
}) => (
  <KindTable
    heading="Memory"
    months={months}
    rows={tiers.map(({ best, ramGb, winner }) => ({
      best,
      key: String(ramGb),
      label: (
        <>
          <strong className="narrow text-lg">{formatGb(ramGb)}</strong>{' '}
          <span className="text-muted">or more</span>
        </>
      ),
      winner,
    }))}
  />
);
