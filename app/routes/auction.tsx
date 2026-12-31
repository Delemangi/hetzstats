import { Link, useSearchParams } from 'react-router';

import type { JudgedServer } from '~/queries/auction.ts';

import { AuctionTable } from '@/components/auction-table.tsx';
import { PageHeader } from '@/components/page.tsx';
import { cityOf } from '@/data/locations.ts';
import {
  matchesFilter,
  readFilter,
  totalStorage,
} from '@/lib/auction-filter.ts';
import { pageMeta } from '@/lib/page-meta.ts';
import { loadAuction } from '~/queries/auction.ts';
import { currentTime, databaseOf } from '~/queries/shared.ts';

import type { Route } from './+types/auction';

export const meta: Route.MetaFunction = () =>
  pageMeta(
    'Hetzner server auction with fair price check',
    'All servers in the Hetzner auction, compared with what similar servers usually cost. Filter by CPU, RAM and storage.',
  );

export const loader = async ({ context }: Route.LoaderArgs) => {
  const now = currentTime();

  return { now, servers: await loadAuction(databaseOf(context), now) };
};

const SORTS: Record<string, [string, (server: JudgedServer) => number]> = {
  deal: [
    'Best deal first',
    (server) => server.guidance?.difference ?? Number.MAX_SAFE_INTEGER,
  ],
  drop: [
    'Next price drop first',
    (server) => server.nextDropAt ?? Number.MAX_SAFE_INTEGER,
  ],
  newest: ['Newest first', (server) => -server.firstSeen],
  price: ['Lowest price first', (server) => server.price],
  ram: ['Cheapest per GB RAM first', (server) => server.price / server.ramGb],
  storage: [
    'Cheapest per TB first',
    (server) => server.price / (totalStorage(server) || 1),
  ],
};
const DEFAULT_SORT = 'price';

const RAM = [32, 64, 128, 256, 512];
const DISK = [1_000, 2_000, 4_000, 8_000, 16_000, 32_000, 64_000];

const FilterSelect = ({
  label,
  onChange,
  options,
  value,
}: {
  label: string;
  onChange: (value: string) => void;
  options: Array<[string, string]>;
  value: string;
}) => (
  <label className="flex flex-col gap-1 text-sm">
    {label}
    <select
      className="field text-base"
      onChange={(event) => {
        onChange(event.target.value);
      }}
      value={value}
    >
      <option value="">Any</option>
      {options.map(([key, text]) => (
        <option
          key={key}
          value={key}
        >
          {text}
        </option>
      ))}
    </select>
  </label>
);

const Auction = ({ loaderData }: Route.ComponentProps) => {
  const { now, servers } = loaderData;
  const [params, setParams] = useSearchParams();
  const filter = readFilter(params);
  const sortKey = params.get('sort') ?? DEFAULT_SORT;
  const [, sortBy] = SORTS[sortKey] ?? [
    '',
    (server: JudgedServer) => server.price,
  ];
  const shown = servers
    .filter((server) => matchesFilter(server, filter))
    .toSorted((a, b) => sortBy(a) - sortBy(b));
  const locations = [...new Set(servers.map(({ location }) => location))];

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

  const check = (name: string, label: string) => (
    <label className="flex min-h-10 cursor-pointer items-center gap-2">
      <input
        checked={params.get(name) === '1'}
        className="size-4 accent-(--link)"
        onChange={(event) => {
          setParam(name, event.target.checked ? '1' : '');
        }}
        type="checkbox"
      />
      {label}
    </label>
  );

  const feed = new URLSearchParams(params);

  feed.delete('sort');
  feed.set('type', 'auction');

  return (
    <>
      <PageHeader title="Server auction">
        Used servers with no setup fee. Each price drops about once a day until
        someone takes the server, so waiting saves money but risks losing it.{' '}
        <Link
          className="text-link"
          to="/prices"
        >
          See what to pay
        </Link>
        .
      </PageHeader>

      <div className="mb-5 grid grid-cols-2 items-end gap-3 sm:grid-cols-3 lg:grid-cols-7">
        <label className="flex flex-col gap-1 text-sm">
          <span>CPU</span>
          <input
            className="field text-base"
            onChange={(event) => {
              setParam('cpu', event.target.value);
            }}
            placeholder="Ryzen, i7-8700"
            type="search"
            value={params.get('cpu') ?? ''}
          />
        </label>
        <FilterSelect
          label="RAM at least"
          onChange={(value) => {
            setParam('ram', value);
          }}
          options={RAM.map((size) => [String(size), `${size} GB`])}
          value={params.get('ram') ?? ''}
        />
        <FilterSelect
          label="Storage at least"
          onChange={(value) => {
            setParam('disk', value);
          }}
          options={DISK.map((size) => [String(size), `${size / 1_000} TB`])}
          value={params.get('disk') ?? ''}
        />
        <FilterSelect
          label="Drive type"
          onChange={(value) => {
            setParam('storage', value);
          }}
          options={[
            ['nvme', 'NVMe'],
            ['sata', 'SATA SSD'],
            ['hdd', 'HDD'],
          ]}
          value={params.get('storage') ?? ''}
        />
        <FilterSelect
          label="Location"
          onChange={(value) => {
            setParam('location', value);
          }}
          options={locations.map((location) => [location, cityOf(location)])}
          value={params.get('location') ?? ''}
        />
        <label className="flex flex-col gap-1 text-sm">
          <span>Net price up to</span>
          <input
            className="field text-base"
            min="0"
            onChange={(event) => {
              setParam('max', event.target.value);
            }}
            placeholder="€"
            type="number"
            value={params.get('max') ?? ''}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span>Sort</span>
          <select
            className="field text-base"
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
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-1">
        {check('ecc', 'ECC memory')}
        {check('gpu', 'With GPU')}
        <p
          aria-live="polite"
          className="ms-auto"
        >
          {shown.length} of {servers.length} servers
        </p>
        <a
          className="text-link"
          href={`/feed.xml?${feed.toString()}`}
        >
          Get this search as a feed
        </a>
      </div>

      {shown.length > 0 ? (
        <AuctionTable
          now={now}
          servers={shown}
        />
      ) : (
        <div className="rounded-md border border-line bg-surface p-6">
          <p>
            No server on offer matches. Loosen a filter, or subscribe to the
            feed to hear when one appears.
          </p>
          <button
            className="text-link mt-3"
            onClick={() => {
              setParams({}, { preventScrollReset: true });
            }}
            type="button"
          >
            Clear all filters
          </button>
        </div>
      )}
    </>
  );
};

export default Auction;
