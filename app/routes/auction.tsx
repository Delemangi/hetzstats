import type { ShouldRevalidateFunctionArgs } from 'react-router';

import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';

import type { JudgedServer } from '~/queries/auction.ts';

import { AuctionFilters } from '@/components/auction-filters.tsx';
import { AuctionTable } from '@/components/auction-table.tsx';
import { Columns } from '@/components/bars.tsx';
import { Figures, PageHeader } from '@/components/page.tsx';
import { Price } from '@/components/price.tsx';
import { PushAlert } from '@/components/push-alert.tsx';
import { cpuSpec } from '@/data/cpus.ts';
import {
  canonicalQuery,
  matchesFilter,
  readFilter,
  totalStorage,
} from '@/lib/auction-filter.ts';
import { formatEuro } from '@/lib/format.ts';
import { priceBands } from '@/lib/market.ts';
import { onlyOnRefresh } from '@/lib/only-on-refresh.ts';
import { pageMeta } from '@/lib/page-meta.ts';
import { usePrice } from '@/lib/settings.ts';
import { useStars } from '@/lib/stars.ts';
import { summarize } from '@/lib/statistics.ts';
import { useAutoRefresh } from '@/lib/use-auto-refresh.ts';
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

const Auction = ({ loaderData }: Route.ComponentProps) => {
  const { now, servers } = loaderData;
  const [params, setParams] = useSearchParams();
  const { stars } = useStars();
  const toShown = usePrice();
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [paging, setPaging] = useState({ limit: PAGE, query: '' });

  useAutoRefresh();

  const filter = readFilter(params);
  const isStarredOnly = params.get('starred') === '1';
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
  const summary = summarize(shown.map(({ price }) => price));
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
  const isFiltered = params
    .keys()
    .some((key) => key !== 'sort' && key !== 'group');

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
    // How the list is laid out is not a filter.
    setParams(isGrouped ? {} : { group: '0' }, { preventScrollReset: true });
  };

  const rows = isGrouped ? leaders : shown;
  // A new search or order starts at the top again.
  const listKey = params.toString();
  const limit = paging.query === listKey ? paging.limit : PAGE;
  const alertQuery = canonicalQuery(params);
  const feed = new URLSearchParams(params);

  feed.delete('sort');
  feed.delete('group');
  feed.delete('starred');
  feed.set('type', 'auction');

  return (
    <>
      <PageHeader title="Server auction">
        Used servers with no setup fee. Prices only fall by a euro or two a day,
        but the real bargains are new listings that go within minutes.{' '}
        <Link
          className="text-link"
          to="/auction/timing"
        >
          See when to buy
        </Link>
        .
      </PageHeader>

      <div className="grid gap-x-12 gap-y-8 lg:grid-cols-[17rem_1fr]">
        <aside aria-label="Filters">
          <button
            aria-expanded={isFilterOpen}
            className="button lg:hidden"
            onClick={() => {
              setIsFilterOpen(!isFilterOpen);
            }}
            type="button"
          >
            {isFilterOpen ? 'Hide filters' : 'Filters'}
          </button>
          <div className={isFilterOpen ? 'max-lg:mt-5' : 'max-lg:hidden'}>
            <AuctionFilters
              filter={filter}
              onChange={setParam}
              params={params}
              servers={servers}
            />
          </div>
        </aside>

        <div className="min-w-0">
          <div className="grid items-end gap-x-12 gap-y-6 xl:grid-cols-[auto_1fr]">
            <Figures
              items={[
                {
                  label: 'Matching',
                  note: `of ${servers.length} servers`,
                  value: shown.length,
                },
                ...(shown.length === 0
                  ? []
                  : [
                      {
                        label: 'Lowest',
                        note: 'per month',
                        tone: 'good' as const,
                        value: <Price net={summary.min} />,
                      },
                      {
                        label: 'Median',
                        note: 'per month',
                        value: <Price net={summary.median} />,
                      },
                    ]),
              ]}
            />
            {shown.length > 1 && (
              <Columns
                columns={priceBands(
                  shown.map(({ price }) => toShown(price)),
                ).map(({ count, from, to }) => ({
                  label: formatEuro(from),
                  title: `${count} from ${formatEuro(from)} to ${formatEuro(to)}`,
                  value: count,
                }))}
                height={84}
                title="Matching servers by price"
              />
            )}
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-2">
            {PRESETS.map(([label, preset]) => {
              const count = servers.filter((server) =>
                matchesFilter(server, readFilter(new URLSearchParams(preset))),
              ).length;

              return count === 0 ? null : (
                <button
                  aria-pressed={
                    params.toString() === new URLSearchParams(preset).toString()
                  }
                  className="chip text-sm"
                  key={label}
                  onClick={() => {
                    setParams(preset, { preventScrollReset: true });
                  }}
                  type="button"
                >
                  {label} <span className="opacity-60">{count}</span>
                </button>
              );
            })}
            {stars.size > 0 && (
              <button
                aria-pressed={isStarredOnly}
                className="chip text-sm"
                onClick={() => {
                  setParam('starred', isStarredOnly ? '' : '1');
                }}
                type="button"
              >
                Starred{' '}
                <span className="opacity-60">{stars.size - gone.length}</span>
              </button>
            )}
          </div>

          <div className="mb-2 mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
            <label className="flex items-center gap-2">
              <span className="text-sm text-muted">Sort</span>
              <select
                className="field"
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
                <span className="opacity-60">{leaders.length}</span>
              )}
            </label>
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

          {isStarredOnly && gone.length > 0 && (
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
          )}

          {shown.length > 0 ? (
            <>
              <AuctionTable
                alike={isGrouped ? alike : undefined}
                now={now}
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
        </div>
      </div>
    </>
  );
};

export default Auction;
