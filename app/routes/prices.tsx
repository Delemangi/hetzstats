import { useState } from 'react';
import { Link } from 'react-router';

import { PageHeader, Section } from '@/components/page.tsx';
import { PriceGuideTable } from '@/components/price-guide-table.tsx';
import { formatDate } from '@/lib/format.ts';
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
  const [query, setQuery] = useState('');
  const shown = rows.filter(({ cpu }) =>
    cpu.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <>
      <PageHeader title="What to pay in the auction">
        The usual price is the median for that CPU and RAM size. A good price is
        in the cheapest quarter and at least 5% below usual. The dot is the
        cheapest one on offer now.
      </PageHeader>

      <label className="mb-4 block max-w-xs">
        <span className="mb-1.5 block text-sm font-semibold">Find a CPU</span>
        <input
          className="field w-full"
          onChange={(event) => {
            setQuery(event.target.value);
          }}
          placeholder="Ryzen, i7-8700"
          type="search"
          value={query}
        />
      </label>
      {shown.length > 0 ? (
        <PriceGuideTable rows={shown} />
      ) : (
        <p className="panel">
          That CPU has not been seen often enough to name a usual price.
        </p>
      )}

      <Section title="How to use these numbers">
        <div className="max-w-prose space-y-3">
          <p>
            Prices of auction servers only fall by a euro or two a day, so
            waiting for a drop saves little. The large savings are new listings
            far below the rest, and those are gone within minutes.{' '}
            <Link
              className="text-link"
              to="/auction/timing"
            >
              See when to buy
            </Link>
            .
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
