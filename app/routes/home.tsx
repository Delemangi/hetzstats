import type { ReactNode } from 'react';
import type { ShouldRevalidateFunctionArgs } from 'react-router';

import { Link } from 'react-router';

import type { RentalOption } from '@/lib/cost.ts';
import type { JudgedServer } from '~/queries/auction.ts';

import { BargainList } from '@/components/bargain-list.tsx';
import { ChangeList } from '@/components/change-list.tsx';
import { NeedControls } from '@/components/need-controls.tsx';
import { Section } from '@/components/page.tsx';
import { Price } from '@/components/price.tsx';
import { RackWall } from '@/components/rack-wall.tsx';
import { RangeBar } from '@/components/range-bar.tsx';
import { cityOf } from '@/data/locations.ts';
import { MILESTONES } from '@/data/milestones.ts';
import { compareText } from '@/lib/collator.ts';
import { totalCost } from '@/lib/cost.ts';
import { newestOfEach } from '@/lib/describe-change.ts';
import { drivesOf } from '@/lib/drives.ts';
import { formatDate, formatGb } from '@/lib/format.ts';
import { KINDS, rankByCost } from '@/lib/market.ts';
import { onlyOnRefresh } from '@/lib/only-on-refresh.ts';
import { toExit, toRackUnit } from '@/lib/rack.ts';
import { useSettings } from '@/lib/settings.ts';
import { summarize } from '@/lib/statistics.ts';
import { newestBargains } from '@/lib/timing.ts';
import { useAutoRefresh } from '@/lib/use-auto-refresh.ts';
import { useNeed } from '@/lib/use-need.ts';
import { loadAuction, loadExits } from '~/queries/auction.ts';
import { loadChanges, PRICE_FIELDS, STOCK_FIELDS } from '~/queries/changes.ts';
import { loadProducts } from '~/queries/products.ts';
import { toRentalOptions } from '~/queries/rental-options.ts';
import { currentTime, databaseOf } from '~/queries/shared.ts';

import type { Route } from './+types/home';

const SHOWN_DEALS = 5;
const SHOWN_BARGAINS = 5;
const SHOWN_CHANGES = 6;
// Enough to find six different ones among stock that flips back and forth.
const CHANGES_READ = 15;
const DAY = 86_400;
const MOST_EXITS = 1_000;

export const meta: Route.MetaFunction = () => [
  { title: 'Hetzstats: Hetzner prices, stock and auction history' },
  {
    content:
      'Find the cheapest Hetzner cloud, dedicated or auction server for what you need, and see whether its price is good.',
    name: 'description',
  },
  {
    content: 'Hetzstats: Hetzner prices, stock and auction history',
    property: 'og:title',
  },
  {
    content:
      'Find the cheapest Hetzner cloud, dedicated or auction server for what you need, and see whether its price is good.',
    property: 'og:description',
  },
];

export const shouldRevalidate = (change: ShouldRevalidateFunctionArgs) =>
  onlyOnRefresh(change);

export const loader = async ({ context }: Route.LoaderArgs) => {
  const database = databaseOf(context);
  const now = currentTime();
  const [auction, cloud, dedicated, changes, exits] = await Promise.all([
    loadAuction(database, now),
    loadProducts(database, 'cloud'),
    loadProducts(database, 'dedicated'),
    loadChanges(database, {
      fields: [...PRICE_FIELDS, ...STOCK_FIELDS],
      limit: SHOWN_CHANGES * CHANGES_READ,
    }),
    loadExits(database, now - DAY, MOST_EXITS),
  ]);
  const options = toRentalOptions({ auction, cloud, dedicated });

  return {
    auctionSummary: summarize(auction.map(({ price }) => price)),
    bargains: newestBargains(auction).slice(0, SHOWN_BARGAINS),
    changes: newestOfEach(changes).slice(0, SHOWN_CHANGES),
    cloud: cloud.toSorted(
      (a, b) =>
        compareText(a.specs.category ?? '', b.specs.category ?? '') ||
        compareText(a.id, b.id),
    ),
    deals: auction
      .filter(
        ({ guidance }) =>
          guidance?.isSameCpu === true && guidance.verdict === 'good',
      )
      .toSorted(
        (a, b) => (a.guidance?.difference ?? 0) - (b.guidance?.difference ?? 0),
      )
      .slice(0, SHOWN_DEALS),
    exits: exits.map(toExit),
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

const cheapestOf = (options: RentalOption[], kind: RentalOption['kind']) =>
  options
    .filter((option) => option.kind === kind)
    .toSorted((a, b) => a.monthly - b.monthly)
    .at(0);

// The lowest price of a kind, and the IPv4 address that goes with it.
const fromOf = (options: RentalOption[], kind: RentalOption['kind']) => {
  const cheapest = cheapestOf(options, kind);

  return { from: cheapest?.monthly ?? 0, ipv4: cheapest?.ipv4 ?? 0 };
};

// One of the three kinds of server, with what it is and what it costs.
const Doorway = ({
  first,
  from,
  ipv4,
  kind,
  second,
  text,
  title,
  to,
}: {
  first: ReactNode;
  from: number;
  ipv4: number;
  kind: 'auction' | 'cloud' | 'dedicated';
  second: ReactNode;
  text: string;
  title: string;
  to: string;
}) => (
  <Link
    className="panel group flex flex-col transition-colors hover:border-muted"
    to={to}
  >
    <h3 className="flex items-center gap-2.5 text-xl">
      <span
        aria-hidden="true"
        className="size-2.5 rounded-full"
        style={{ background: `var(--kind-${kind})` }}
      />
      {title}
    </h3>
    <p className="mt-2 text-muted">{text}</p>
    <p className="mt-5">
      <span className="text-sm text-muted">from </span>
      <span className="num text-3xl font-medium">
        <Price
          ipv4={ipv4}
          net={from}
        />
      </span>
      <span className="text-sm text-muted"> a month</span>
    </p>
    <ul className="mt-4 space-y-1 border-t border-line pt-4 text-sm">
      <li>{first}</li>
      <li>{second}</li>
    </ul>
    <span className="text-link mt-5 self-start">
      See{' '}
      {title === 'Server auction'
        ? 'the auction'
        : `${title.toLowerCase()} servers`}
    </span>
  </Link>
);

type SoldOut = { href: string; name: string; price: number };

const CLOUD_IPV4 = 0.5;

// The cheapest cloud type that would do but is sold out everywhere. Someone
// who knows its price would otherwise think the answer is wrong.
const soldOutFor = (
  cloud: Array<{
    id: string;
    name: string;
    offers: Array<{ available: null | number; priceMonthly: null | number }>;
    specs: { cores?: number; diskGb?: number; ramGb?: number };
  }>,
  need: { cores: number; disk: number; ram: number },
): null | SoldOut => {
  const [cheapest] = cloud
    .filter(
      ({ offers, specs }) =>
        (specs.cores ?? 0) >= need.cores &&
        (specs.ramGb ?? 0) >= need.ram &&
        (specs.diskGb ?? 0) >= need.disk &&
        offers.length > 0 &&
        offers.every(({ available }) => available !== 1),
    )
    .map(({ id, name, offers }) => ({
      href: `/${id.replace(':', '/')}`,
      name,
      price: Math.min(
        ...offers.map(({ priceMonthly }) => priceMonthly ?? Infinity),
      ),
    }))
    .filter(({ price }) => Number.isFinite(price))
    .toSorted((a, b) => a.price - b.price);

  return cheapest ?? null;
};

const Answer = ({
  months,
  option,
  others,
  soldOut,
  total,
}: {
  months: number;
  option: RentalOption;
  others: RentalOption[];
  soldOut: null | SoldOut;
  total: number;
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
    <div className="mt-4 border-t border-line pt-3">
      <strong className="text-2xl text-cheaper">
        <Price
          ipv4={option.ipv4}
          net={option.monthly}
        />
      </strong>{' '}
      / month
      <p className="text-sm text-muted">
        <Price net={total} /> total for {months}{' '}
        {months === 1 ? 'month' : 'months'} including setup
      </p>
    </div>
    <p className="mt-5">
      <Link
        className="button button-main"
        to={option.href}
      >
        See this server
      </Link>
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
              <span className="shrink-0 text-right">
                <Price
                  ipv4={other.ipv4}
                  net={other.monthly}
                />
                {other.setup > 0 && (
                  <span className="block text-xs text-muted">
                    plus <Price net={other.setup} /> setup
                  </span>
                )}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    )}
    {soldOut !== null && (
      <p className="mt-3 text-sm text-muted">
        <Link
          className="text-link"
          to={soldOut.href}
        >
          {soldOut.name}
        </Link>{' '}
        would do for{' '}
        <Price
          ipv4={CLOUD_IPV4}
          net={soldOut.price}
        />
        , but it is sold out everywhere. Its page can alert you when it is back.
      </p>
    )}
  </div>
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
  const {
    auctionSummary,
    bargains,
    changes,
    cloud,
    deals,
    exits,
    now,
    options,
    rack,
  } = loaderData;
  const { need, params, set } = useNeed();
  const { settings } = useSettings();

  useAutoRefresh();

  const ranked = rankByCost(options, need, settings.hasIpv4);
  const [best] = ranked;
  const others = KINDS.filter((kind) => kind !== best?.kind).flatMap((kind) => {
    const option = ranked.find((item) => item.kind === kind);

    return option === undefined ? [] : [option];
  });
  const missed = soldOutFor(cloud, need);
  const addressShare = settings.hasIpv4 ? 1 : 0;
  const isMissedCheaper =
    missed !== null &&
    best !== undefined &&
    missed.price + addressShare * CLOUD_IPV4 <
      best.monthly + best.setup / need.months + addressShare * best.ipv4;
  const newServers = options.filter(({ kind }) => kind === 'Dedicated');
  const auctionIpv4 = fromOf(options, 'Auction').ipv4;
  const cells = cloud.flatMap(({ offers }) => offers);
  const inStock = cells.filter(({ available }) => available === 1).length;
  const soldOut = cloud.filter(({ offers }) =>
    offers.every(({ available }) => available !== 1),
  ).length;

  return (
    <>
      <div className="band py-5 sm:py-12">
        <div className="grid gap-x-16 gap-y-5 lg:grid-cols-[1fr_22rem]">
          <div>
            <h1 className="max-w-3xl text-3xl leading-[1.12] sm:text-[3.4rem]">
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
                  {` a month gets you at least ${need.cores}\u{A0}${unitOf(best, need.cores)} and ${formatGb(need.ram).replace(' ', '\u{A0}')} at Hetzner`}
                </>
              )}
            </h1>
            <p className="mt-3 max-w-[62ch] sm:text-lg leading-snug text-muted">
              Average monthly cost over {need.months}{' '}
              {need.months === 1 ? 'month' : 'months'}, including setup.
            </p>
            <NeedControls
              className="requirements mt-4 grid max-w-3xl gap-x-5 sm:gap-x-12 gap-y-2 grid-cols-2"
              need={need}
              onChange={set}
            />
            <p className="mt-3">
              <Link
                className="text-link"
                to={`/compare?${params.toString()}`}
              >
                {`Compare ${ranked.length} ${ranked.length === 1 ? 'match' : 'matches'}`}
              </Link>
            </p>
          </div>
          {best !== undefined && (
            <Answer
              months={need.months}
              option={best}
              others={others}
              soldOut={isMissedCheaper ? missed : null}
              total={totalCost(best, need.months, settings.hasIpv4)}
            />
          )}
        </div>
        <div className="mt-12">
          <h2 className="text-2xl mb-1">Live auction</h2>
          <p className="text-muted mb-4">
            Each light is one server. Matches stay lit as you adjust the
            sliders.
          </p>
          <RackWall
            bestHref={ranked.find(({ kind }) => kind === 'Auction')?.href}
            exits={exits}
            need={need}
            now={now}
            units={rack}
          />
        </div>
      </div>

      <Section
        aside={
          <Link
            className="text-link"
            to="/auction/worth"
          >
            Which is cheapest for what I need?
          </Link>
        }
        title="Three ways to rent a server at Hetzner"
      >
        <div className="grid gap-4 md:grid-cols-3">
          <Doorway
            first={`${auctionSummary.count} servers on offer right now`}
            from={auctionSummary.min}
            ipv4={auctionIpv4}
            kind="auction"
            second={
              <>
                Half of them cost{' '}
                <Price
                  ipv4={auctionIpv4}
                  net={auctionSummary.median}
                />{' '}
                or less
              </>
            }
            text="Used dedicated servers at a lower price. No setup fee, and the price falls until someone takes it."
            title="Server auction"
            to="/auction"
          />
          <Doorway
            first={`${Math.round((inStock / (cells.length || 1)) * 100)}% of types and locations in stock`}
            {...fromOf(options, 'Cloud')}
            kind="cloud"
            second={`${soldOut} types sold out everywhere`}
            text="Virtual servers billed by the hour and ready in seconds. Small ones are often sold out."
            title="Cloud"
            to="/cloud"
          />
          <Doorway
            first={`${newServers.length} models on sale`}
            {...fromOf(options, 'Dedicated')}
            kind="dedicated"
            second={
              <>
                Setup fee from{' '}
                <Price net={lowest(newServers.map(({ setup }) => setup))} />,
                paid once
              </>
            }
            text="New hardware at fixed prices. The setup fee makes short rentals expensive."
            title="Dedicated"
            to="/dedicated"
          />
        </div>
      </Section>

      <div className="grid gap-x-14 lg:grid-cols-2">
        <Section
          aside={
            <Link
              className="text-link"
              to="/auction/timing"
            >
              When to buy
            </Link>
          }
          intro="At least 15% cheaper than every comparable server on offer for over an hour, and no dearer than servers like it usually are."
          title="Bargains right now"
        >
          <BargainList
            now={now}
            servers={bargains}
          />
        </Section>
        <Section
          aside={
            <Link
              className="text-link"
              to="/auction?deal=1"
            >
              All below their usual price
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
