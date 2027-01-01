import { Link } from 'react-router';

import type { JudgedServer, StatRow } from '~/queries/auction.ts';

import { BarList, Columns } from '@/components/bars.tsx';
import { HistoryPanel } from '@/components/history-panel.tsx';
import { PageHeader, Panel, Section } from '@/components/page.tsx';
import { Price } from '@/components/price.tsx';
import { RangeBar } from '@/components/range-bar.tsx';
import { cpuSpec } from '@/data/cpus.ts';
import { cityOf } from '@/data/locations.ts';
import { totalStorage } from '@/lib/auction-filter.ts';
import { drivesOf } from '@/lib/drives.ts';
import {
  formatDate,
  formatDateTime,
  formatDuration,
  formatEuro,
  formatPrice,
} from '@/lib/format.ts';
import { dropsPerHour, priceBands } from '@/lib/market.ts';
import { pageMeta } from '@/lib/page-meta.ts';
import { usePrice } from '@/lib/settings.ts';
import { summarize } from '@/lib/statistics.ts';
import { loadAuction, loadExits, loadStats } from '~/queries/auction.ts';
import {
  currentTime,
  databaseOf,
  DAY,
  loadPreciseStart,
  loadTrackingStart,
} from '~/queries/shared.ts';

import type { Route } from './+types/auction-market';

const SCALE_SHARE = 0.95;
const PERIODS = [7, 30, 90, 365];
const DEFAULT_PERIOD = 30;
const SHOWN_EXITS = 12;
const DROP_HOURS = 24;
const GB_PER_TB = 1_000;

export const meta: Route.MetaFunction = () =>
  pageMeta(
    'Hetzner auction market statistics',
    'What Hetzner auction servers cost by CPU, memory, drive type and location, when prices drop, and which servers just left.',
  );

export const loader = async ({ context, request }: Route.LoaderArgs) => {
  const database = databaseOf(context);
  const now = currentTime();
  const asked = Number(new URL(request.url).searchParams.get('days'));
  const days = PERIODS.includes(asked) ? asked : DEFAULT_PERIOD;
  const [servers, exits, since, all, vendor, location, timedSince] =
    await Promise.all([
      loadAuction(database, now),
      loadExits(database, now - DAY, 500),
      loadTrackingStart(database, now),
      loadStats(database, now, days, 'all'),
      loadStats(database, now, days, 'vendor'),
      loadStats(database, now, days, 'location'),
      loadPreciseStart(database, now),
    ]);

  return {
    all,
    days,
    exits,
    // Older rows count every server listed during a day, not those on offer
    // at one moment, so a count cannot run across the two.
    location: location.filter(({ hour }) => hour >= timedSince),
    now,
    servers,
    since,
    timedSince,
    vendor,
  };
};

const line = (rows: StatRow[], pick: (row: StatRow) => number) =>
  rows.map((row) => ({ at: row.hour, value: pick(row) }));

const VENDORS: Array<[string, string, number]> = [
  ['intel', 'Intel', 1],
  ['amd', 'AMD', 2],
];

const DRIVE_TYPES = [
  ['NVMe', 'nvmeGb'],
  ['SATA SSD', 'sataGb'],
  ['HDD', 'hddGb'],
] as const;

// Servers with one drive type only, or its price per TB would mean nothing.
const perTb = (servers: JudgedServer[], field: 'hddGb' | 'nvmeGb' | 'sataGb') =>
  servers
    .filter(
      (server) => server[field] > 0 && server[field] === totalStorage(server),
    )
    .map((server) => (server.price / server[field]) * GB_PER_TB);

type Slice = { key: string; label: string; servers: JudgedServer[] };

const sliceBy = (
  servers: JudgedServer[],
  keyOf: (server: JudgedServer) => null | string,
  labelOf: (key: string, first: JudgedServer) => string,
): Slice[] => {
  const slices: Slice[] = [];

  for (const [key, group] of Map.groupBy(servers, keyOf)) {
    const [first] = group;

    if (key !== null && first !== undefined) {
      slices.push({ key, label: labelOf(key, first), servers: group });
    }
  }

  return slices;
};

const RangeTable = ({
  hrefOf,
  slices,
  title,
}: {
  hrefOf: (key: string) => string;
  slices: Slice[];
  title: string;
}) => {
  const toShown = usePrice();
  const rows = slices.map((slice) => ({
    ...slice,
    summary: summarize(slice.servers.map(({ price }) => price)),
  }));
  // A handful of very dear servers would squeeze every other bar into a
  // tick, so the scale ends where 95% of the prices do.
  const prices = rows
    .flatMap(({ servers }) => servers.map(({ price }) => price))
    .toSorted((a, b) => a - b);
  const highest = prices.at(-1) ?? 1;
  const scale = {
    high: prices[Math.floor((prices.length - 1) * SCALE_SHARE)] ?? highest,
    low: prices[0] ?? 1,
  };

  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th scope="col">{title}</th>
            <th
              className="number"
              scope="col"
            >
              On offer
            </th>
            <th
              className="number"
              scope="col"
            >
              Lowest
            </th>
            <th
              className="number"
              scope="col"
            >
              Median
            </th>
            <th
              className="w-1/3"
              scope="col"
            >
              <span className="num flex justify-between gap-2 whitespace-nowrap">
                <span>{formatEuro(toShown(scale.low))}</span>
                <span>
                  {formatEuro(toShown(scale.high))}
                  {scale.high < highest && '+'}
                </span>
              </span>
            </th>
            <th
              className="number"
              scope="col"
            >
              Per GB
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ key, label, servers, summary }) => (
            <tr key={key}>
              <th
                className="whitespace-nowrap"
                scope="row"
              >
                <Link
                  className="font-semibold hover:underline"
                  to={hrefOf(key)}
                >
                  {label}
                </Link>
              </th>
              <td className="number">{summary.count}</td>
              <td className="number">
                <Price net={summary.min} />
              </td>
              <td className="number font-semibold">
                <Price net={summary.median} />
              </td>
              <td>
                <RangeBar
                  price={null}
                  scale={scale}
                  summary={summary}
                  verdict="usual"
                />
              </td>
              <td className="number">
                <Price
                  net={
                    summarize(servers.map(({ price, ramGb }) => price / ramGb))
                      .median
                  }
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

const bySize = (a: Slice, b: Slice) => b.servers.length - a.servers.length;
const byKey = (a: Slice, b: Slice) => Number(a.key) - Number(b.key);

const Market = ({ loaderData }: Route.ComponentProps) => {
  const {
    all,
    days,
    exits,
    location,
    now,
    servers,
    since,
    timedSince,
    vendor,
  } = loaderData;
  const toShown = usePrice();
  const from = Math.max(now - days * DAY, all[0]?.hour ?? now);
  const summary = summarize(servers.map(({ price }) => price));
  const drops = dropsPerHour(
    servers.map(({ nextDropAt }) => nextDropAt),
    now,
    DROP_HOURS,
  );
  const busiest = drops.toSorted((a, b) => b.count - a.count)[0];
  const cpus = sliceBy(
    servers,
    ({ cpuSlug }) => cpuSlug,
    (_, first) => first.cpu,
  ).toSorted(bySize);
  const judged = servers.filter(({ guidance }) => guidance !== null);
  const good = judged.filter(({ guidance }) => guidance?.verdict === 'good');
  const lastDay = Math.min(DAY, now - since);

  return (
    <>
      <PageHeader
        figures={[
          {
            label: 'Median price',
            note: 'per month',
            value: <Price net={summary.median} />,
          },
          {
            label: 'Middle half',
            note: 'of all servers',
            value: `${formatEuro(toShown(summary.p25))} to ${formatEuro(toShown(summary.p75))}`,
          },
          {
            label: 'Good prices',
            note: `of ${judged.length} that can be judged`,
            tone: 'good',
            value: good.length,
          },
          {
            label: 'Left the auction',
            note: `in ${formatDuration(lastDay)}`,
            value: exits.length,
          },
          ...(busiest === undefined
            ? []
            : [
                {
                  label: 'Most drops in one hour',
                  note: `from ${formatDateTime(busiest.at)}`,
                  tone: 'soon' as const,
                  value: busiest.count,
                },
              ]),
        ]}
        title="Auction statistics"
      >
        {`What the ${servers.length} servers in the auction cost right now, when they get cheaper, and which ones people took.`}
      </PageHeader>

      <div className="mt-12 grid gap-5 lg:grid-cols-2">
        <Panel
          text="How many servers there are in each price band. The median is in the green one."
          title="Where the prices are"
        >
          <Columns
            columns={priceBands(servers.map(({ price }) => toShown(price))).map(
              ({ count, from: low, to }) => ({
                label: formatEuro(low),
                title: `${count} from ${formatEuro(low)} to ${formatEuro(to)}`,
                value: count,
                ...(low <= toShown(summary.median) &&
                  to > toShown(summary.median) && { tone: 'good' as const }),
              }),
            )}
            title="Auction servers by monthly price"
          />
        </Panel>
        <Panel
          text="Servers that get cheaper in each of the next 24 hours, in UTC. The busiest hour is amber."
          title="When prices drop next"
        >
          <Columns
            columns={drops.map(({ at, count }, index) => {
              const hour = String(new Date(at * 1_000).getUTCHours()).padStart(
                2,
                '0',
              );

              return {
                ...(index % 4 === 0 && { label: `${hour}:00` }),
                title: `${count} within the hour from ${formatDateTime(at)}`,
                value: count,
                ...(at === busiest?.at && { tone: 'soon' as const }),
              };
            })}
            title="Price drops per hour over the next day"
          />
        </Panel>
        <Panel
          text="Lowest and median monthly price per TB, for servers with only that type of drive."
          title="What a terabyte costs"
        >
          <BarList
            bars={DRIVE_TYPES.flatMap(([label, field]) => {
              const values = perTb(servers, field);

              return values.length === 0
                ? []
                : [
                    {
                      label: `${label}, lowest`,
                      value: toShown(Math.min(...values)),
                    },
                    {
                      label: `${label}, median`,
                      note: `${values.length} servers`,
                      value: toShown(summarize(values).median),
                    },
                  ];
            })}
            format={formatPrice}
          />
        </Panel>
        <Panel
          text="Servers on offer by the year their CPU came out."
          title="How old the hardware is"
        >
          <BarList
            bars={sliceBy(
              servers,
              ({ cpuSlug }) => {
                const year = cpuSpec(cpuSlug, 1)?.year;

                return year === undefined ? null : String(year);
              },
              String,
            )
              .toSorted((a, b) => byKey(b, a))
              .map(({ label, servers: group }) => ({
                label,
                note: (
                  <>
                    median{' '}
                    <Price
                      net={summarize(group.map(({ price }) => price)).median}
                    />
                  </>
                ),
                value: group.length,
              }))}
            format={String}
          />
        </Panel>
      </div>

      <Section
        intro="The thin line runs from the lowest to the highest price, the thick part is the middle half, and the mark is the median."
        title="Prices by CPU"
      >
        <RangeTable
          hrefOf={(key) => `/cpus/${key}`}
          slices={cpus}
          title="CPU"
        />
      </Section>

      <div className="grid gap-x-12 xl:grid-cols-2">
        <Section title="Prices by memory">
          <RangeTable
            hrefOf={(key) => `/auction?ram=${key}`}
            slices={sliceBy(
              servers,
              ({ ramGb }) => String(ramGb),
              (key) => `${key} GB`,
            ).toSorted(byKey)}
            title="Memory"
          />
        </Section>
        <Section title="Prices by location">
          <RangeTable
            hrefOf={(key) => `/auction?location=${key}`}
            slices={sliceBy(
              servers,
              (server) => server.location,
              cityOf,
            ).toSorted(bySize)}
            title="Location"
          />
        </Section>
      </div>

      <div className="mt-16 grid gap-5 lg:grid-cols-2">
        <Panel
          text="Where the servers on offer stand."
          title="Busiest datacenters"
        >
          <BarList
            bars={sliceBy(servers, ({ datacenter }) => datacenter, String)
              .toSorted(bySize)
              .slice(0, SHOWN_EXITS)
              .map(({ label, servers: group }) => ({
                label,
                value: group.length,
              }))}
            format={String}
          />
        </Panel>
        <Panel
          text="Usually rented, sometimes withdrawn by Hetzner. The price is the last one before it left."
          title="Just left the auction"
        >
          {exits.length === 0 ? (
            <p className="text-muted">
              No server has left since recording began.
            </p>
          ) : (
            <ol className="divide-y divide-line">
              {exits.slice(0, SHOWN_EXITS / 2).map((server) => (
                <li key={server.id}>
                  <Link
                    className="group grid grid-cols-[1fr_auto] gap-4 py-2.5"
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
                    <span className="text-end">
                      <span className="block font-semibold">
                        <Price
                          ipv4={server.ipv4Price}
                          net={server.price}
                        />
                      </span>
                      <span className="narrow block text-sm text-muted">
                        {formatDuration(now - (server.leftAt ?? now))} ago
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </div>

      <Section
        aside={
          <nav
            aria-label="Period"
            className="flex flex-wrap gap-1.5"
          >
            {PERIODS.map((period) => (
              <Link
                aria-current={period === days ? 'true' : undefined}
                className="chip text-sm"
                key={period}
                preventScrollReset
                to={`?days=${period}`}
              >
                {period === 365 ? '1 year' : `${period} days`}
              </Link>
            ))}
          </nav>
        }
        title="Over time"
      >
        <p className="mb-5 max-w-prose text-muted">
          {`Until ${formatDate(timedSince)} there is one figure a day, taken over every server listed that day. Since then there is one an hour, of the servers on offer at that moment, which leaves out the cheap ones that are gone within minutes.`}
        </p>
        <div className="grid gap-5 lg:grid-cols-2">
          <HistoryPanel
            format={formatPrice}
            from={from}
            isStepped={false}
            series={VENDORS.map(([key, label, color]) => ({
              color,
              label,
              points: line(
                vendor.filter((row) => row.key === key),
                ({ median }) => toShown(median),
              ),
            }))}
            title="Median price by CPU maker"
            to={now}
          />
          <HistoryPanel
            format={(value) => String(Math.round(value))}
            from={Math.max(from, timedSince)}
            isStepped={false}
            series={['fsn1', 'nbg1', 'hel1'].map((key, index) => ({
              color: index + 1,
              label: cityOf(key),
              points: line(
                location.filter((row) => row.key === key),
                ({ count }) => count,
              ),
            }))}
            title={`Servers on offer by location, since ${formatDate(timedSince)}`}
            to={now}
          />
          <HistoryPanel
            format={formatPrice}
            from={from}
            isStepped={false}
            series={[
              {
                color: 1,
                label: 'per GB',
                points: line(all, ({ perRamGb }) => toShown(perRamGb)),
              },
            ]}
            title="Median price per GB of memory"
            to={now}
          />
          <HistoryPanel
            format={formatPrice}
            from={from}
            isStepped={false}
            series={[
              {
                color: 1,
                label: 'per TB',
                points: line(all, ({ perStorageTb }) =>
                  toShown(perStorageTb ?? 0),
                ),
              },
            ]}
            title="Median price per TB of storage"
            to={now}
          />
        </div>
      </Section>
    </>
  );
};

export default Market;
