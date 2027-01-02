import type { ReactNode, RefObject } from 'react';
import type { ShouldRevalidateFunctionArgs } from 'react-router';

import { useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';

import type { Expectation } from '@/lib/expect.ts';
import type { JudgedServer } from '~/queries/auction.ts';

import { AuctionFilters } from '@/components/auction-filters.tsx';
import { AuctionTable } from '@/components/auction-table.tsx';
import { Columns } from '@/components/bars.tsx';
import { Figures, PageHeader } from '@/components/page.tsx';
import { Price } from '@/components/price.tsx';
import { PushAlert } from '@/components/push-alert.tsx';
import { SavedSearches } from '@/components/saved-searches.tsx';
import { MAX_PICKS, ServerPicks } from '@/components/server-picks.tsx';
import { cpuSpec } from '@/data/cpus.ts';
import { cityOf } from '@/data/locations.ts';
import {
  canonicalQuery,
  describeFilter,
  matchesFilter,
  readFilter,
  totalStorage,
} from '@/lib/auction-filter.ts';
import { specQuery } from '@/lib/expect.ts';
import { formatEuro } from '@/lib/format.ts';
import { priceBands } from '@/lib/market.ts';
import { onlyOnRefresh } from '@/lib/only-on-refresh.ts';
import { pageMeta } from '@/lib/page-meta.ts';
import { usePrice } from '@/lib/settings.ts';
import { useStars } from '@/lib/stars.ts';
import { summarize } from '@/lib/statistics.ts';
import { useAutoRefresh } from '@/lib/use-auto-refresh.ts';
import { useExpectation } from '@/lib/use-expectation.ts';
import { loadAuction } from '~/queries/auction.ts';
import { currentTime, databaseOf } from '~/queries/shared.ts';

import type { Route } from './+types/auction';

export const meta: Route.MetaFunction = () =>
  pageMeta(
    'Hetzner server auction with fair price check',
    'All servers in the Hetzner auction, compared with what similar servers usually cost. Filter by CPU, memory and storage.',
  );

export const shouldRevalidate = (change: ShouldRevalidateFunctionArgs) =>
  onlyOnRefresh(change);

export const loader = async ({ context }: Route.LoaderArgs) => {
  const now = currentTime();

  return { now, servers: await loadAuction(databaseOf(context), now) };
};

const SORTS: Record<string, [string, (server: JudgedServer) => number]> = {
  deal: [
    'Furthest below comparable servers',
    (server) =>
      server.nextPrice === null
        ? Number.MAX_SAFE_INTEGER
        : server.price / server.nextPrice,
  ],
  newest: ['Newest first', (server) => -server.firstSeen],
  price: ['Lowest price first', (server) => server.price],
  ram: ['Cheapest per GB memory', (server) => server.price / server.ramGb],
  storage: [
    'Cheapest per TB storage',
    (server) => {
      const storage = totalStorage(server);

      return storage === 0 ? Number.MAX_SAFE_INTEGER : server.price / storage;
    },
  ],
  value: [
    'Most CPU performance per euro',
    (server) => {
      const score = cpuSpec(server.cpuSlug, server.cpuCount)?.score ?? null;

      return score === null ? Number.MAX_SAFE_INTEGER : server.price / score;
    },
  ],
};
const DEFAULT_SORT = 'price';
// Rows shown before asking for more. The whole list is far too long to scan.
const PAGE = 40;

// Common jobs for a server, as ready-made filters.
const PRESETS: Array<[string, Record<string, string>]> = [
  ['Big storage', { disk: '16000', sort: 'storage', storage: 'hdd' }],
  ['Lots of memory', { ram: '128', sort: 'ram' }],
  ['Many cores', { cores: '12', sort: 'price' }],
  ['Fast NVMe', { disk: '2000', sort: 'storage', storage: 'nvme' }],
];

const TOLERANCE = 1.05;
// What Hetzner charges for the IPv4 address of an auction server.
const IPV4 = 1.7;

const standingOf = (lowest: number, { catchable, standing }: Expectation) => {
  if (lowest <= catchable * TOLERANCE) {
    return ['text-cheaper', 'as low as it gets on a typical day'];
  }

  if (standing === null) {
    return ['', 'above the lowest of a typical day'];
  }

  return lowest <= standing.median * TOLERANCE
    ? ['', 'about what it usually is']
    : ['text-dearer', 'more than usual, so waiting may pay off'];
};

// What the cheapest server of a search usually costs, so today's can be
// judged.
const Expected = ({
  found,
  lowest,
}: {
  found: Expectation | null;
  lowest: null | number;
}) => (
  <div className="panel mt-6">
    <h2 className="text-sm text-muted">
      What to expect to pay for this, from the last 30 days
    </h2>
    {found === null ? (
      <p className="mt-1.5">
        A server like this was on offer on too few days to say what is usual.
      </p>
    ) : (
      <>
        <p className="mt-1.5 text-lg">
          {found.standing !== null && (
            <>
              On any day, the cheapest one costs{' '}
              <strong className="num">
                <Price
                  ipv4={IPV4}
                  net={found.standing.low}
                />
                {found.standing.high > found.standing.low && (
                  <>
                    {' '}
                    to{' '}
                    <Price
                      ipv4={IPV4}
                      net={found.standing.high}
                    />
                  </>
                )}
              </strong>
              .{' '}
            </>
          )}
          Cheaper ones turn up and are gone within hours, on a typical day from{' '}
          <strong className="num text-cheaper">
            <Price
              ipv4={IPV4}
              net={found.catchable}
            />
          </strong>
          .
        </p>
        <p className="mt-1 text-sm text-muted">
          {lowest !== null && (
            <>
              Today&apos;s cheapest is{' '}
              <span className={`font-semibold ${standingOf(lowest, found)[0]}`}>
                {standingOf(lowest, found)[1]}
              </span>
              .{' '}
            </>
          )}
          {found.days < found.window
            ? `One was on offer on ${found.days} of ${found.window} days. `
            : ''}
          The first price is for servers that stayed a day or more, over the
          middle half of days. An alert for this search catches the short-lived
          ones.
        </p>
      </>
    )}
  </div>
);

const selectionOf = (
  params: URLSearchParams,
  setParam: (key: string, value: string) => void,
) => {
  const ids = [
    ...new Set(
      (params.get('pick') ?? '')
        .split(',')
        .map(Number)
        .filter((id) => Number.isSafeInteger(id) && id > 0),
    ),
  ].slice(0, MAX_PICKS);
  return {
    ids,
    toggle: (id: number) => {
      setParam(
        'pick',
        (ids.includes(id)
          ? ids.filter((other) => other !== id)
          : [...ids, id]
        ).join(','),
      );
    },
  };
};
const FilterSheet = ({
  children,
  clear,
  count,
  onClose,
  sheetRef,
}: {
  children: ReactNode;
  clear: () => void;
  count: number;
  onClose: () => void;
  sheetRef: RefObject<HTMLDialogElement | null>;
}) => (
  <dialog
    aria-label="Filter servers"
    className="fixed inset-x-0 bottom-0 top-auto mx-auto w-full max-w-lg max-h-[88dvh] rounded-t-xl bg-paper text-ink backdrop:bg-black/50 overscroll-contain"
    onClose={onClose}
    ref={sheetRef}
  >
    <div className="flex items-center justify-between sticky top-0 z-10 bg-paper p-4 border-b border-line">
      <h2 className="text-xl">Filter servers</h2>
      <button
        className="text-link"
        onClick={() => {
          sheetRef.current?.close();
        }}
        type="button"
      >
        Close
      </button>
    </div>
    <div className="px-5 py-4">{children}</div>
    <div className="sticky bottom-0 flex items-center justify-between gap-2 bg-surface border-t border-line p-4">
      <button
        className="text-link text-sm"
        onClick={clear}
        type="button"
      >
        Clear all filters
      </button>
      <button
        className="button button-main"
        onClick={() => {
          sheetRef.current?.close();
        }}
        type="button"
      >
        Show {count} {count === 1 ? 'server' : 'servers'}
      </button>
    </div>
  </dialog>
);
const AuctionStats = ({
  distribution,
  shown,
  total,
}: {
  distribution: Array<{ label: string; title: string; value: number }>;
  shown: JudgedServer[];
  total: number;
}) => {
  const summary = summarize(shown.map(({ price }) => price));
  return (
    <div className="grid items-end gap-x-12 gap-y-6 xl:grid-cols-[auto_1fr]">
      <div className="auction-figures">
        <Figures
          items={[
            {
              label: 'Matching',
              note: `of ${total} servers`,
              value: shown.length,
            },
            ...(shown.length === 0
              ? []
              : [
                  {
                    label: 'Lowest',
                    note: 'per month',
                    tone: 'good' as const,
                    value: (
                      <Price
                        ipv4={IPV4}
                        net={summary.min}
                      />
                    ),
                  },
                  {
                    label: 'Median',
                    note: 'per month',
                    value: (
                      <Price
                        ipv4={IPV4}
                        net={summary.median}
                      />
                    ),
                  },
                ]),
          ]}
        />
      </div>
      {shown.length > 1 && (
        <div className="hidden lg:block">
          <Columns
            columns={distribution}
            height={84}
            title="Matching servers by price"
          />
        </div>
      )}
    </div>
  );
};
const GoneStars = ({ gone }: { gone: number[] }) =>
  gone.length > 0 && (
    <p className="mb-3 text-muted">
      Starred servers that have left the auction:{' '}
      {gone.map((id, index) => (
        <span key={id}>
          {index > 0 && ', '}
          <Link
            className="text-link"
            to={`/auction/${id}`}
          >
            {id}
          </Link>
        </span>
      ))}
    </p>
  );

const StarFilter = ({
  count,
  hasStars,
  isStarredOnly,
  toggle,
}: {
  count: number;
  hasStars: boolean;
  isStarredOnly: boolean;
  toggle: () => void;
}) =>
  (hasStars || isStarredOnly) && (
    <button
      aria-pressed={isStarredOnly}
      className="chip text-sm"
      onClick={toggle}
      type="button"
    >
      Starred <span className="opacity-75">{count}</span>
    </button>
  );

const Auction = ({ loaderData }: Route.ComponentProps) => {
  const { now, servers } = loaderData;
  const [params, setParams] = useSearchParams();
  const { stars } = useStars();
  const toShown = usePrice();
  const expectation = useExpectation(specQuery(params));
  const [isOpen, setIsOpen] = useState(false);
  const sheetRef = useRef<HTMLDialogElement>(null);
  const [paging, setPaging] = useState({ limit: PAGE, query: '' });

  useAutoRefresh();

  const filter = readFilter(params);
  const isStarredOnly = params.get('starred') === '1';
  // The cheapest server with this hardware, whatever price cap is set.
  const ofSpec = servers
    .filter((server) =>
      matchesFilter(server, { ...filter, bargain: false, deal: false, max: 0 }),
    )
    .map(({ price }) => price);
  const cheapestOfSpec = ofSpec.length === 0 ? null : Math.min(...ofSpec);
  const sortKey = params.get('sort') ?? DEFAULT_SORT;
  const [, sortBy] = SORTS[sortKey] ?? [
    '',
    (server: JudgedServer) => server.price,
  ];
  const shown = servers
    .filter(
      (server) =>
        matchesFilter(server, filter) &&
        (!isStarredOnly || stars.has(server.id)),
    )
    .toSorted((a, b) => sortBy(a) - sortBy(b));

  const isGrouped = params.get('group') !== '0';
  // Sorted already, so the first of each configuration is its best.
  const groups = Map.groupBy(shown, ({ configKey }) => configKey);
  const leaders = shown.filter(
    (server) => groups.get(server.configKey)?.[0] === server,
  );
  const alike = new Map(
    [...groups].map(([key, group]) => [key, group.slice(1)]),
  );
  const onOffer = new Set(servers.map(({ id }) => id));
  const gone = [...stars.difference(onOffer)];
  const active = [...new URLSearchParams(canonicalQuery(params))].map(
    ([name, value]) => ({
      label: describeFilter(
        readFilter(new URLSearchParams({ [name]: value })),
        cityOf,
      ),
      name,
    }),
  );
  const isFiltered = active.length > 0 || isStarredOnly;
  const setParam = (name: string, value: string) => {
    setParams(
      (previous) => {
        if (value === '') {
          previous.delete(name);
        } else {
          previous.set(name, value);
        }

        return previous;
      },
      { preventScrollReset: true, replace: true },
    );
  };

  const clear = () => {
    const next = new URLSearchParams(params);
    for (const { name } of active) next.delete(name);
    next.delete('starred');
    setParams(next, { preventScrollReset: true });
  };

  const rows = isGrouped ? leaders : shown;
  // A new search or order starts at the top again.
  const search = new URLSearchParams(params);
  search.delete('pick');
  const listKey = search.toString();
  const limit = paging.query === listKey ? paging.limit : PAGE;
  const alertQuery = canonicalQuery(params);
  const feed = new URLSearchParams(search);

  feed.delete('sort');
  feed.delete('group');
  feed.delete('starred');
  feed.set('type', 'auction');

  const selection = selectionOf(params, setParam);
  const distribution = priceBands(
    shown.map(({ ipv4Price, price }) => toShown(price, ipv4Price)),
  ).map(({ count, from, to }) => ({
    label: formatEuro(from),
    title: `${count} from ${formatEuro(from)} to ${formatEuro(to)}`,
    value: count,
  }));
  const controls = (
    <AuctionFilters
      filter={filter}
      onChange={setParam}
      params={params}
      servers={servers}
    />
  );
  return (
    <>
      <PageHeader title="Server auction">
        Used servers with no setup fee.{' '}
        <Link
          className="text-link"
          to="/auction/timing"
        >
          See when to buy
        </Link>
      </PageHeader>
      <div className="grid gap-x-12 lg:grid-cols-[17rem_1fr]">
        <aside
          aria-label="Filters"
          className="hidden lg:block sticky top-4 max-h-[calc(100dvh-2rem)] self-start overflow-y-auto px-1 pb-3"
        >
          {!isOpen && controls}
        </aside>
        <FilterSheet
          clear={clear}
          count={shown.length}
          onClose={() => {
            setIsOpen(false);
          }}
          sheetRef={sheetRef}
        >
          {isOpen && controls}
        </FilterSheet>
        <div className="min-w-0">
          <AuctionStats
            distribution={distribution}
            shown={shown}
            total={servers.length}
          />
          <div className="mt-4 flex flex-wrap items-center gap-2 max-sm:[&>.chip]:px-2">
            {active.map(({ label, name }) => (
              <button
                aria-label={`Remove ${label}`}
                className="chip text-sm max-w-full"
                key={name}
                onClick={() => {
                  setParam(name, '');
                }}
                type="button"
              >
                <span className="truncate">{label}</span> ×
              </button>
            ))}
            {PRESETS.map(([label, preset]) => {
              const next = new URLSearchParams(params);
              for (const [key, value] of Object.entries(preset))
                next.set(key, value);
              const combined = readFilter(next);
              const count = servers.filter(
                (server) =>
                  matchesFilter(server, combined) &&
                  (!isStarredOnly || stars.has(server.id)),
              ).length;
              const applied = Object.keys(preset).every(
                (key) =>
                  key === 'sort' || params.get(key) === (preset[key] ?? null),
              );
              return count === 0 || applied ? null : (
                <button
                  className="chip text-sm"
                  key={label}
                  onClick={() => {
                    setParams(next, { preventScrollReset: true });
                  }}
                  type="button"
                >
                  {label} <span className="opacity-75">{count}</span>
                </button>
              );
            })}
            <StarFilter
              count={stars.size - gone.length}
              hasStars={stars.size > 0}
              isStarredOnly={isStarredOnly}
              toggle={() => {
                setParam('starred', isStarredOnly ? '' : '1');
              }}
            />
          </div>

          <div className="sticky top-0 z-10 bg-paper border-b border-line py-2 mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
            <button
              aria-haspopup="dialog"
              className="button lg:hidden"
              onClick={() => {
                setIsOpen(true);
                sheetRef.current?.showModal();
              }}
              type="button"
            >
              Filters{active.length > 0 && ` (${active.length})`}
            </button>
            <label className="flex min-w-0 flex-1 items-center gap-2 max-sm:basis-[55%] sm:flex-none">
              <span className="text-sm text-muted max-sm:sr-only">Sort</span>
              <select
                className="field w-full min-w-0 sm:w-auto"
                onChange={(event) => {
                  setParam('sort', event.target.value);
                }}
                value={sortKey}
              >
                {Object.entries(SORTS).map(([value, [text]]) => (
                  <option
                    key={value}
                    value={value}
                  >
                    {text}
                  </option>
                ))}
              </select>
            </label>
            <label className="chip text-sm">
              <input
                checked={isGrouped}
                className="sr-only"
                onChange={() => {
                  setParam('group', isGrouped ? '0' : '');
                }}
                type="checkbox"
              />
              Group identical
              {isGrouped && (
                <span className="opacity-75">{leaders.length}</span>
              )}
            </label>
            <ServerPicks
              count={shown.length}
              selection={selection}
              servers={servers}
            />
          </div>
          <div className="my-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            <SavedSearches query={alertQuery} />
            {isFiltered && (
              <button
                className="text-link"
                onClick={clear}
                type="button"
              >
                Clear all filters
              </button>
            )}
            <p
              aria-live="polite"
              className="sr-only"
            >
              {shown.length} of {servers.length} servers
            </p>
            <div className="ms-auto flex flex-wrap items-start justify-end gap-x-5 gap-y-1">
              {alertQuery !== '' && (
                <PushAlert
                  isQuiet
                  labels={['Alert me about new matches', 'Stop alerts']}
                  query={alertQuery}
                />
              )}
              <a
                className="text-link"
                href={`/feed.xml?${feed.toString()}`}
              >
                Get this search as a feed
              </a>
            </div>
          </div>

          {isStarredOnly && <GoneStars gone={gone} />}
          {shown.length > 0 ? (
            <>
              <AuctionTable
                alike={isGrouped ? alike : undefined}
                now={now}
                selection={selection}
                servers={rows.slice(0, limit)}
              />
              {rows.length > limit && (
                <p className="mt-5 text-center">
                  <button
                    className="button"
                    onClick={() => {
                      setPaging({ limit: limit + PAGE, query: listKey });
                    }}
                    type="button"
                  >
                    {`Show ${Math.min(PAGE, rows.length - limit)} more of ${rows.length - limit}`}
                  </button>
                </p>
              )}
            </>
          ) : (
            <div className="panel">
              <p className="text-lg font-semibold">
                No server on offer matches right now
              </p>
              <p className="mt-1 text-muted">
                The auction changes by the minute. Loosen a filter, or use the
                alert and feed links above to hear when one appears.
              </p>
              <button
                className="button mt-4"
                onClick={clear}
                type="button"
              >
                Show all servers
              </button>
            </div>
          )}
          {expectation !== null && (
            <Expected
              found={expectation.data}
              lowest={cheapestOfSpec}
            />
          )}

          {shown.length > 1 && (
            <details className="lg:hidden mt-6">
              <summary className="mb-4">Price distribution</summary>
              <Columns
                columns={distribution}
                height={84}
                title="Matching servers by price"
              />
            </details>
          )}
        </div>
      </div>
    </>
  );
};

export default Auction;
