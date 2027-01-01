import { Link } from 'react-router';

import type { PriceGuideRow } from '~/queries/price-guide.ts';

import { cpuSpec } from '@/data/cpus.ts';
import { goodPrice } from '@/lib/guidance.ts';

import { Price, VerdictLabel } from './price.tsx';
import { RangeBar } from './range-bar.tsx';

const IPV4 = 1.7;

export const PriceGuideTable = ({ rows }: { rows: PriceGuideRow[] }) => {
  const scale = {
    high: Math.max(...rows.map(({ summary }) => summary.max)),
    low: Math.min(...rows.map(({ summary }) => summary.min)),
  };

  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th scope="col">CPU and memory</th>
            <th
              className="number max-md:hidden"
              scope="col"
            >
              Good below
            </th>
            <th
              className="number"
              scope="col"
            >
              Usual price
            </th>
            <th
              className="w-1/4 max-md:hidden"
              scope="col"
            >
              Price range seen
            </th>
            <th
              className="number"
              scope="col"
            >
              Cheapest now
            </th>
            <th
              className="max-md:hidden"
              scope="col"
            >
              Verdict
            </th>
            <th
              className="number max-md:hidden"
              scope="col"
            >
              Seen
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const spec = cpuSpec(row.cpuSlug, 1);

            return (
              <tr key={`${row.cpuSlug}-${row.ramGb}`}>
                <th
                  className="md:min-w-44"
                  scope="row"
                >
                  <Link
                    className="font-semibold hover:underline"
                    to={`/cpus/${row.cpuSlug}`}
                  >
                    {row.cpu}
                  </Link>
                  <span className="narrow block text-sm text-muted">
                    {row.ramGb} GB
                    {spec !== null && `, ${spec.cores} cores, ${spec.year}`}
                  </span>
                </th>
                <td className="number max-md:hidden">
                  <span className="best font-medium">
                    <Price
                      ipv4={IPV4}
                      net={goodPrice(row.summary)}
                    />
                  </span>
                </td>
                <td className="number font-semibold">
                  <Price
                    ipv4={IPV4}
                    net={row.summary.median}
                  />
                  <span className="narrow block text-sm font-normal text-muted md:hidden">
                    good below{' '}
                    <Price
                      ipv4={IPV4}
                      net={goodPrice(row.summary)}
                    />
                  </span>
                </td>
                <td className="max-md:hidden">
                  <RangeBar
                    price={row.current?.price ?? null}
                    scale={scale}
                    summary={row.summary}
                    verdict={row.current?.verdict ?? 'usual'}
                  />
                </td>
                <td className="number">
                  {row.current === null ? (
                    <span className="text-muted">None</span>
                  ) : (
                    <Link
                      className="text-link"
                      to={`/auction/${row.current.id}`}
                    >
                      <Price
                        ipv4={IPV4}
                        net={row.current.price}
                      />
                    </Link>
                  )}
                </td>
                <td className="max-md:hidden">
                  {row.current !== null && (
                    <VerdictLabel verdict={row.current.verdict} />
                  )}
                </td>
                <td className="number text-muted max-md:hidden">
                  {row.summary.count}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
