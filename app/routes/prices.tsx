import { Link } from 'react-router';

import { PageHeader, Section } from '@/components/page.tsx';
import { Price, VerdictLabel } from '@/components/price.tsx';
import { cpuSpec } from '@/data/cpus.ts';
import { formatDate } from '@/lib/format.ts';
import { goodPrice } from '@/lib/guidance.ts';
import { pageMeta } from '@/lib/page-meta.ts';
import { buildPriceGuide } from '~/queries/price-guide.ts';
import {
  currentTime,
  databaseOf,
  loadMarket,
  loadTrackingStart,
} from '~/queries/shared.ts';

import type { Route } from './+types/prices';

export const meta: Route.MetaFunction = () =>
  pageMeta(
    'What to pay for a Hetzner auction server',
    'The usual price, a good price and the lowest price seen for every CPU and RAM size in the Hetzner server auction.',
  );

export const loader = async ({ context }: Route.LoaderArgs) => {
  const database = databaseOf(context);
  const now = currentTime();
  const [market, since] = await Promise.all([
    loadMarket(database, now),
    loadTrackingStart(database, now),
  ]);

  return {
    left: market.filter(({ leftAt }) => leftAt !== null).length,
    rows: buildPriceGuide(market),
    since,
    total: market.length,
  };
};

const Prices = ({ loaderData }: Route.ComponentProps) => {
  const { left, rows, since, total } = loaderData;

  return (
    <>
      <PageHeader title="What to pay in the auction">
        The usual price is the median for that CPU and RAM size. A good price is
        in the cheapest quarter and at least 5% below usual.
      </PageHeader>

      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">CPU and RAM</th>
              <th scope="col">Cores</th>
              <th scope="col">Good below</th>
              <th scope="col">Usual price</th>
              <th scope="col">Lowest seen</th>
              <th scope="col">Cheapest now</th>
              <th scope="col">Verdict</th>
              <th scope="col">On offer</th>
              <th scope="col">Servers compared</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={`${row.cpuSlug}-${row.ramGb}`}>
                <th scope="row">
                  <Link
                    className="text-link narrow text-base font-semibold"
                    to={`/auction?cpu=${encodeURIComponent(row.cpu)}&ram=${row.ramGb}`}
                  >
                    {row.cpu}
                  </Link>
                  <span className="block">{row.ramGb} GB</span>
                </th>
                <td>{cpuSpec(row.cpuSlug, 1)?.cores ?? ''}</td>
                <td className="font-semibold">
                  <Price
                    ipv4={1.7}
                    net={goodPrice(row.summary)}
                  />
                </td>
                <td className="font-semibold">
                  <Price
                    ipv4={1.7}
                    net={row.summary.median}
                  />
                </td>
                <td>
                  <Price
                    ipv4={1.7}
                    net={row.summary.min}
                  />
                </td>
                <td>
                  {row.current === null ? (
                    <span className="text-muted">None on offer</span>
                  ) : (
                    <Link
                      className="text-link"
                      to={`/auction/${row.current.id}`}
                    >
                      <Price
                        ipv4={1.7}
                        net={row.current.price}
                      />
                    </Link>
                  )}
                </td>
                <td>
                  {row.current !== null && (
                    <VerdictLabel verdict={row.current.verdict} />
                  )}
                </td>
                <td>{row.onOffer}</td>
                <td>{row.summary.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Section title="How to use these numbers">
        <div className="max-w-prose space-y-3">
          <p>
            Every auction server starts high and gets cheaper about once a day.
            If yours is above the usual price and you can wait, wait. Once it
            falls below the good price, another buyer is likely to take it
            first.
          </p>
          <p>
            Drives, ECC memory and GPUs change what a server is worth. The page
            of each server compares it with closer matches than this table.
          </p>
          <p>
            Based on {total} servers seen since {formatDate(since)}, {left} of
            which have left the auction. Leaving usually means it was rented,
            but Hetzner can also withdraw a server. The guidance gets better as
            more servers come and go. Combinations seen fewer than six times are
            left out.
          </p>
        </div>
      </Section>
    </>
  );
};

export default Prices;
