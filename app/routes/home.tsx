import type { ShouldRevalidateFunctionArgs } from 'react-router';

import { Link } from 'react-router';

import type { RentalOption } from '@/lib/cost.ts';
import type { JudgedServer } from '~/queries/auction.ts';

import { ChangeList } from '@/components/change-list.tsx';
import { Countdown } from '@/components/countdown.tsx';
import { MemoryTiers } from '@/components/memory-tiers.tsx';
import { NeedControls } from '@/components/need-controls.tsx';
import { Figures, Section } from '@/components/page.tsx';
import { Price } from '@/components/price.tsx';
import { RackWall } from '@/components/rack-wall.tsx';
import { RangeBar } from '@/components/range-bar.tsx';
import { StockGrid } from '@/components/stock-grid.tsx';
import { cityOf } from '@/data/locations.ts';
import { MILESTONES } from '@/data/milestones.ts';
import { compareText } from '@/lib/collator.ts';
import { drivesOf } from '@/lib/drives.ts';
import { formatDate, formatGb } from '@/lib/format.ts';
import { cheapestByMemory, KINDS, rankByCost } from '@/lib/market.ts';
import { onlyOnRefresh } from '@/lib/only-on-refresh.ts';
import { toRackUnit } from '@/lib/rack.ts';
import { useSettings } from '@/lib/settings.ts';
import { summarize } from '@/lib/statistics.ts';
import { useAutoRefresh } from '@/lib/use-auto-refresh.ts';
import { useNeed } from '@/lib/use-need.ts';
import { loadAuction } from '~/queries/auction.ts';
import { loadChanges, PRICE_FIELDS, STOCK_FIELDS } from '~/queries/changes.ts';
import { loadProducts } from '~/queries/products.ts';
import { toRentalOptions } from '~/queries/rental-options.ts';
import { currentTime, databaseOf } from '~/queries/shared.ts';

import type { Route } from './+types/home';

const TIERS = [4, 8, 16, 32, 64, 128, 256];
const TIER_MONTHS = 12;
const SHOWN_DEALS = 5;
const SHOWN_DROPS = 6;
const SHOWN_CHANGES = 6;
const GB_PER_TB = 1_000;

export const meta: Route.MetaFunction = () => [
  { title: 'Hetzstats: Hetzner prices, stock and auction history' },
  {
    content:
      'Find the cheapest Hetzner cloud, dedicated or auction server for what you need, and see whether its price is good.',
    name: 'description',
  },
];

export const shouldRevalidate = (change: ShouldRevalidateFunctionArgs) =>
  onlyOnRefresh(change);

export const loader = async ({ context }: Route.LoaderArgs) => {
  const database = databaseOf(context);
  const now = currentTime();
  const [auction, cloud, dedicated, changes] = await Promise.all([
    loadAuction(database, now),
    loadProducts(database, 'cloud'),
    loadProducts(database, 'dedicated'),
    loadChanges(database, {
      fields: [...PRICE_FIELDS, ...STOCK_FIELDS],
      limit: SHOWN_CHANGES,
    }),
  ]);
  const options = toRentalOptions({ auction, cloud, dedicated });

  return {
    auctionSummary: summarize(auction.map(({ price }) => price)),
    changes,
    cloud: cloud.toSorted(
      (a, b) =>
        compareText(a.specs.category ?? '', b.specs.category ?? '') ||
        compareText(a.id, b.id),
    ),
    deals: auction
      .filter(
        ({ guidance }) =>
          guidance?.isSameCpu === true && guidance.difference < 0,
      )
      .toSorted(
        (a, b) => (a.guidance?.difference ?? 0) - (b.guidance?.difference ?? 0),
      )
      .slice(0, SHOWN_DEALS),
    drops: auction
      .filter(({ nextDropAt }) => nextDropAt !== null && nextDropAt > now)
      .toSorted((a, b) => (a.nextDropAt ?? 0) - (b.nextDropAt ?? 0))
      .slice(0, SHOWN_DROPS),
    now,
    options,
    rack: auction.map(toRackUnit),
  };
};

const lowest = (values: number[]) =>
  values.length === 0 ? 0 : Math.min(...values);

const unitOf = ({ kind }: RentalOption, count: number) => {
  if (kind === 'Cloud') {
    return 'vCPU';
  }

  return count === 1 ? 'core' : 'cores';
};

const Answer = ({
  option,
  others,
}: {
  option: RentalOption;
  others: RentalOption[];
}) => (
  <div className="panel self-start">
    <p className="text-sm text-muted">Cheapest match</p>
    <p className="mt-1 text-2xl font-semibold tracking-tight">
      <Link
        className="hover:underline"
        to={option.href}
      >
        {option.name}
      </Link>
    </p>
    <p className="mt-1 text-muted">
      {option.kind}, {option.locations.map(cityOf).join(', ')}
    </p>
    <p className="mt-3">
      {option.cores ?? '?'} {option.kind === 'Cloud' ? 'vCPU' : 'cores'},{' '}
      {option.ramGb} GB, {option.storage}
      {option.setup > 0 && (
        <>
          , plus <Price net={option.setup} /> setup
        </>
      )}
    </p>
    {others.length > 0 && (
      <ul className="mt-4 divide-y divide-line border-y border-line text-sm">
        {others.map((other) => (
          <li key={other.id}>
            <Link
              className="group flex items-baseline justify-between gap-3 py-2"
              to={other.href}
            >
              <span className="truncate group-hover:underline">
                <span className="text-muted">{other.kind}</span> {other.name}
              </span>
              <Price
                ipv4={other.ipv4}
                net={other.monthly}
              />
            </Link>
          </li>
        ))}
      </ul>
    )}
    <p className="mt-5">
      <Link
        className="button button-main"
        to={option.href}
      >
        See this server
      </Link>
    </p>
  </div>
);

const DropList = ({ drops, now }: { drops: JudgedServer[]; now: number }) => (
  <ol className="divide-y divide-line">
    {drops.map((server) => (
      <li key={server.id}>
        <Link
          className="group grid grid-cols-[4.75rem_1fr_auto] items-center gap-4 py-3"
          to={`/auction/${server.id}`}
        >
          <span className="num text-xl text-soon">
            <Countdown
              at={server.nextDropAt ?? now}
              now={now}
            />
          </span>
          <span className="min-w-0">
            <span className="block truncate font-semibold group-hover:underline">
              {server.cpu}
            </span>
            <span className="narrow block truncate text-sm text-muted">
              {server.ramGb} GB, {drivesOf(server)}
            </span>
          </span>
          <span className="font-semibold">
            <Price
              ipv4={server.ipv4Price}
              net={server.price}
            />
          </span>
        </Link>
      </li>
    ))}
  </ol>
);

const DealList = ({ deals }: { deals: JudgedServer[] }) => (
  <ol className="divide-y divide-line">
    {deals.map((server) =>
      server.guidance === null ? null : (
        <li key={server.id}>
          <Link
            className="group grid grid-cols-[1fr_auto] items-center gap-x-4 py-3 sm:grid-cols-[1fr_9rem_5rem]"
            to={`/auction/${server.id}`}
          >
            <span className="min-w-0">
              <span className="block truncate font-semibold group-hover:underline">
                {server.cpu}
              </span>
              <span className="narrow block truncate text-sm text-muted">
                {server.ramGb} GB, {drivesOf(server)}
              </span>
            </span>
            <span className="max-sm:order-last max-sm:col-span-2">
              <RangeBar
                price={server.price}
                summary={server.guidance.summary}
                verdict={server.guidance.verdict}
              />
            </span>
            <span className="text-end">
              <span className="block font-semibold">
                <Price
                  ipv4={server.ipv4Price}
                  net={server.price}
                />
              </span>
              <span
                className={`block text-sm ${server.guidance.verdict === 'good' ? 'text-cheaper' : 'text-muted'}`}
              >
                {`${Math.abs(server.guidance.difference).toFixed(0)}% below`}
              </span>
            </span>
          </Link>
        </li>
      ),
    )}
  </ol>
);

const Home = ({ loaderData }: Route.ComponentProps) => {
  const { auctionSummary, changes, cloud, deals, drops, now, options, rack } =
    loaderData;
  const { need, params, set } = useNeed();
  const { settings } = useSettings();

  useAutoRefresh();

  const ranked = rankByCost(options, need, settings.hasIpv4);
  const [best] = ranked;
  const others = KINDS.filter((kind) => kind !== best?.kind).flatMap((kind) => {
    const option = ranked.find((item) => item.kind === kind);

    return option === undefined ? [] : [option];
  });
  const auction = options.filter(({ kind }) => kind === 'Auction');
  const cells = cloud.flatMap(({ offers }) => offers);
  const inStock = cells.filter(({ available }) => available === 1).length;
  const soldOut = cloud.filter(({ offers }) =>
    offers.every(({ available }) => available !== 1),
  ).length;

  return (
    <>
      <div className="band pb-10 pt-10 sm:pt-14">
        <div className="grid gap-x-16 gap-y-10 lg:grid-cols-[1fr_22rem]">
          <div>
            <h1 className="max-w-3xl text-4xl leading-[1.12] sm:text-[3.4rem]">
              {best === undefined ? (
                'Hetzner sells nothing that large right now'
              ) : (
                <>
                  <span className="text-cheaper">
                    <Price
                      ipv4={best.ipv4}
                      net={best.monthly + best.setup / need.months}
                    />
                  </span>
                  {` a month gets you ${need.cores}\u{A0}${unitOf(best, need.cores)} and ${formatGb(need.ram).replace(' ', '\u{A0}')} at Hetzner`}
                </>
              )}
            </h1>
            <p className="mt-5 max-w-[62ch] text-lg leading-snug text-muted">
              Say what you need. The racks below are the live server auction,
              one slot per server, and the ones that fit stay lit.
            </p>
            <NeedControls
              className="mt-8 grid max-w-3xl gap-x-12 gap-y-4 sm:grid-cols-2"
              need={need}
              onChange={set}
            />
            <p className="mt-6">
              <Link
                className="text-link"
                to={`/compare?${params.toString()}`}
              >
                {`Compare all ${ranked.length} matches, cloud and dedicated too`}
              </Link>
            </p>
          </div>
          {best !== undefined && (
            <Answer
              option={best}
              others={others}
            />
          )}
        </div>
        <div className="mt-12">
          <RackWall
            bestHref={ranked.find(({ kind }) => kind === 'Auction')?.href}
            need={need}
            now={now}
            units={rack}
          />
        </div>
      </div>

      <div className="border-b border-line py-8">
        <Figures
          items={[
            {
              label: 'Servers in the auction',
              note: (
                <>
                  Half cost <Price net={auctionSummary.median} /> or less
                </>
              ),
              value: auctionSummary.count,
            },
            {
              label: 'Cloud stock',
              note: `${soldOut} types sold out everywhere`,
              value: `${Math.round((inStock / (cells.length || 1)) * 100)}%`,
            },
            {
              label: 'Cheapest GB of memory',
              note: 'per month, auction',
              value: (
                <Price
                  net={lowest(
                    auction.map(({ monthly, ramGb }) => monthly / ramGb),
                  )}
                />
              ),
            },
            {
              label: 'Cheapest TB of storage',
              note: 'per month, auction',
              value: (
                <Price
                  net={lowest(
                    auction
                      .filter(({ diskGb }) => diskGb > 0)
                      .map(
                        ({ diskGb, monthly }) => (monthly / diskGb) * GB_PER_TB,
                      ),
                  )}
                />
              ),
            },
            {
              label: 'Cheapest dedicated core',
              note: 'per month, any server',
              value: (
                <Price
                  net={lowest(
                    options
                      .filter(({ kind }) => kind !== 'Cloud')
                      // An unknown core count can never be the cheapest.
                      .map(({ cores, monthly }) =>
                        cores === null ? Infinity : monthly / cores,
                      ),
                  )}
                />
              ),
            },
          ]}
        />
      </div>

      <div className="grid gap-x-14 lg:grid-cols-2">
        <Section
          aside={
            <Link
              className="text-link"
              to="/auction?sort=drop"
            >
              All by next drop
            </Link>
          }
          intro="Auction prices fall about once a day until someone takes the server."
          title="Next price drops"
        >
          <DropList
            drops={drops}
            now={now}
          />
        </Section>
        <Section
          aside={
            <Link
              className="text-link"
              to="/auction?sort=deal"
            >
              All by deal
            </Link>
          }
          intro="The thick bar is what similar servers cost, the dot is this one."
          title="Furthest below their usual price"
        >
          {deals.length > 0 ? (
            <DealList deals={deals} />
          ) : (
            <p>No auction server is below its usual price right now.</p>
          )}
        </Section>
      </div>

      <Section
        intro={`Average price per month over ${TIER_MONTHS} months, setup fee included. The cheapest is green.`}
        title="Cloud, dedicated or auction?"
      >
        <MemoryTiers
          months={TIER_MONTHS}
          tiers={cheapestByMemory(
            options,
            TIERS,
            TIER_MONTHS,
            settings.hasIpv4,
          )}
        />
      </Section>

      <Section
        aside={
          <Link
            className="text-link"
            to="/cloud"
          >
            Prices and stock by location
          </Link>
        }
        intro="A lit dot is in stock, a ring is sold out, and nothing means it is not sold there."
        title="Cloud stock right now"
      >
        <StockGrid products={cloud} />
      </Section>

      <Section
        aside={
          <Link
            className="text-link"
            to="/changes"
          >
            All changes
          </Link>
        }
        title="Latest price and stock changes"
      >
        {changes.length > 0 ? (
          <ChangeList changes={changes} />
        ) : (
          <p>
            Nothing has changed since recording began. Hetzner&apos;s last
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
        )}
      </Section>
    </>
  );
};

export default Home;
