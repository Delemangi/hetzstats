import type { ReactNode } from 'react';

import { Link } from 'react-router';

import { ChangeList } from '@/components/change-list.tsx';
import { Section } from '@/components/page.tsx';
import { PriceFigure, VerdictLabel } from '@/components/price.tsx';
import { StepChart } from '@/components/step-chart.tsx';
import { cityOf } from '@/data/locations.ts';
import { MILESTONES } from '@/data/milestones.ts';
import { formatDate, formatGb, formatPrice } from '@/lib/format.ts';
import { loadAuction, loadStats } from '~/queries/auction.ts';
import { loadChanges, PRICE_FIELDS } from '~/queries/changes.ts';
import { loadProducts } from '~/queries/products.ts';
import { currentTime, databaseOf } from '~/queries/shared.ts';

import type { Route } from './+types/home';

const CHART_DAYS = 30;
const DAY = 86_400;

export const meta: Route.MetaFunction = () => [
  { title: 'Hetzstats: Hetzner prices, stock and auction history' },
  {
    content:
      'See what Hetzner cloud, dedicated and auction servers cost now, what they cost before, what is in stock, and whether a price is good.',
    name: 'description',
  },
];

export const loader = async ({ context }: Route.LoaderArgs) => {
  const database = databaseOf(context);
  const now = currentTime();
  const [auction, cloud, dedicated, changes, stats] = await Promise.all([
    loadAuction(database, now),
    loadProducts(database, 'cloud'),
    loadProducts(database, 'dedicated'),
    loadChanges(database, { fields: PRICE_FIELDS, limit: 6 }),
    loadStats(database, now, CHART_DAYS, 'all'),
  ]);
  const cheapest = (products: typeof cloud) =>
    products
      .flatMap((product) =>
        product.offers
          .filter(
            ({ available, priceMonthly }) =>
              available === 1 && priceMonthly !== null,
          )
          .map((offer) => ({
            href: `/${product.id.replace(':', '/')}`,
            location: offer.location,
            name: product.name,
            price: offer.priceMonthly ?? 0,
            setup: offer.setup,
            specs: product.specs,
          })),
      )
      .toSorted((a, b) => a.price - b.price)[0] ?? null;
  const bestDeal =
    auction
      .filter(
        ({ guidance }) => guidance?.verdict === 'good' && guidance.isSameCpu,
      )
      .toSorted(
        (a, b) => (a.guidance?.difference ?? 0) - (b.guidance?.difference ?? 0),
      )[0] ?? null;

  return {
    auctionCount: auction.length,
    bestDeal,
    changes,
    cheapestAuction: auction[0] ?? null,
    cheapestCloud: cheapest(cloud),
    cheapestDedicated: cheapest(dedicated),
    now,
    soldOut: cloud
      .filter(({ offers }) => offers.every(({ available }) => available === 0))
      .map(({ name }) => name),
    stats,
  };
};

const ShelfLabel = ({
  children,
  href,
  ipv4,
  name,
  net,
  title,
}: {
  children: ReactNode;
  href: string;
  ipv4: number;
  name: string;
  net: number;
  title: string;
}) => (
  <li>
    <p className="mb-2 font-semibold">{title}</p>
    <Link
      className="group block rounded-xs bg-tag px-4 pb-3 pt-3.5 text-tag-ink shadow-[0_2px_0_#c99b00] hover:shadow-[0_4px_0_#c99b00] motion-safe:transition-shadow"
      to={href}
    >
      <span className="block truncate font-semibold group-hover:underline">
        {name}
      </span>
      <span className="mt-2 block text-6xl">
        <PriceFigure
          ipv4={ipv4}
          net={net}
        />
      </span>
      <span className="mt-2 block text-sm">{children}</span>
    </Link>
  </li>
);

const Home = ({ loaderData }: Route.ComponentProps) => {
  const {
    auctionCount,
    bestDeal,
    changes,
    cheapestAuction,
    cheapestCloud,
    cheapestDedicated,
    now,
    soldOut,
    stats,
  } = loaderData;
  const from = Math.max(now - CHART_DAYS * DAY, stats[0]?.hour ?? now);

  return (
    <>
      <h1 className="max-w-3xl text-4xl leading-[1.05] sm:text-5xl">
        What Hetzner costs today, and whether that is a good price
      </h1>
      <p className="mt-5 max-w-2xl text-lg text-muted">
        Every cloud type, dedicated server and auction listing, recorded around
        the clock. No account needed.
      </p>

      <ul className="mt-10 grid items-end gap-5 border-b-8 border-rail pb-3 sm:grid-cols-3">
        {cheapestCloud !== null && (
          <ShelfLabel
            href={cheapestCloud.href}
            ipv4={0.5}
            name={cheapestCloud.name}
            net={cheapestCloud.price}
            title="Cheapest cloud server in stock"
          >
            {`${cheapestCloud.specs.cores} vCPU, ${cheapestCloud.specs.ramGb} GB RAM, ${cityOf(cheapestCloud.location)}`}
          </ShelfLabel>
        )}
        {cheapestAuction !== null && (
          <ShelfLabel
            href={`/auction/${cheapestAuction.id}`}
            ipv4={cheapestAuction.ipv4Price}
            name={cheapestAuction.cpu}
            net={cheapestAuction.price}
            title="Cheapest auction server"
          >
            {`${cheapestAuction.ramGb} GB RAM, ${formatGb(cheapestAuction.nvmeGb + cheapestAuction.sataGb + cheapestAuction.hddGb)}, no setup fee`}
          </ShelfLabel>
        )}
        {cheapestDedicated !== null && (
          <ShelfLabel
            href={cheapestDedicated.href}
            ipv4={1.7}
            name={cheapestDedicated.name}
            net={cheapestDedicated.price}
            title="Cheapest new dedicated server"
          >
            {`${cheapestDedicated.specs.cores} cores, ${cheapestDedicated.specs.ramGb} GB RAM, plus ${formatPrice(cheapestDedicated.setup)} setup`}
          </ShelfLabel>
        )}
      </ul>
      <p className="mt-3 text-sm text-muted">Prices per month.</p>

      {bestDeal?.guidance && (
        <p className="mt-8 text-lg">
          <VerdictLabel verdict="good" />:{' '}
          <Link
            className="text-link font-semibold"
            to={`/auction/${bestDeal.id}`}
          >
            {bestDeal.cpu} with {bestDeal.ramGb} GB RAM
          </Link>{' '}
          is {Math.abs(bestDeal.guidance.difference).toFixed(0)}% below its
          usual price, the largest discount in the auction now.
        </p>
      )}

      <Section
        aside={
          <Link
            className="text-link"
            to="/changes"
          >
            All changes
          </Link>
        }
        title="Latest price changes"
      >
        {changes.length > 0 ? (
          <ChangeList changes={changes} />
        ) : (
          <div className="rounded-md border border-line bg-surface p-5">
            <p>
              No price has changed since recording began. Hetzner&apos;s last
              announced change was on{' '}
              {formatDate(Date.parse(MILESTONES[0]?.date ?? '') / 1_000)}:{' '}
              <a
                className="text-link"
                href={MILESTONES[0]?.url}
              >
                {MILESTONES[0]?.title}
              </a>
              .
            </p>
          </div>
        )}
      </Section>

      <Section
        aside={
          <Link
            className="text-link"
            to="/auction/market"
          >
            Market statistics
          </Link>
        }
        title="Servers in the auction"
      >
        <div className="rounded-md border border-line bg-surface p-5">
          <p className="mb-4">
            <strong>{auctionCount}</strong> servers are on offer. A small
            auction usually means fewer bargains.
          </p>
          <StepChart
            format={(value) => String(Math.round(value))}
            from={from}
            series={[
              {
                color: 1,
                label: 'servers',
                points: stats.map(({ count, hour }) => ({
                  at: hour,
                  value: count,
                })),
              },
            ]}
            title="Number of auction servers over the last 30 days"
            to={now}
          />
        </div>
      </Section>

      <Section
        aside={
          <Link
            className="text-link"
            to="/cloud"
          >
            Stock by location
          </Link>
        }
        title="Sold out cloud servers"
      >
        {soldOut.length > 0 ? (
          <p>
            Not available in any location right now:{' '}
            {soldOut.map((name, index) => (
              <span key={name}>
                {index > 0 && ', '}
                <Link
                  className="text-link font-semibold"
                  to={`/cloud/${name.toLowerCase()}`}
                >
                  {name}
                </Link>
              </span>
            ))}
            .
          </p>
        ) : (
          <p>Every cloud type is available in at least one location.</p>
        )}
      </Section>
    </>
  );
};

export default Home;
