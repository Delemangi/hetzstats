import { Link } from 'react-router';

import type { StatRow } from '~/queries/auction.ts';

import { PageHeader, Section } from '@/components/page.tsx';
import { Price } from '@/components/price.tsx';
import { StepChart } from '@/components/step-chart.tsx';
import { cityOf } from '@/data/locations.ts';
import { formatPrice } from '@/lib/format.ts';
import { pageMeta } from '@/lib/page-meta.ts';
import { usePrice } from '@/lib/settings.ts';
import { loadStats } from '~/queries/auction.ts';
import { currentTime, databaseOf, DAY, loadMarket } from '~/queries/shared.ts';

import type { Route } from './+types/auction-market';

const PERIODS = [7, 30, 90, 365];
const DEFAULT_PERIOD = 30;

export const meta: Route.MetaFunction = () =>
  pageMeta(
    'Hetzner auction market statistics',
    'How many servers are in the Hetzner auction and what they cost by CPU, RAM, storage and location over time.',
  );

export const loader = async ({ context, request }: Route.LoaderArgs) => {
  const database = databaseOf(context);
  const now = currentTime();
  const asked = Number(new URL(request.url).searchParams.get('days'));
  const days = PERIODS.includes(asked) ? asked : DEFAULT_PERIOD;
  // Tables only need the newest hour; two hours cover a late poll.
  const recent = 2 / 24;
  const [market, all, vendor, ram, storage, location, cpu] = await Promise.all([
    loadMarket(database, now),
    loadStats(database, now, days, 'all'),
    loadStats(database, now, days, 'vendor'),
    loadStats(database, now, recent, 'ram'),
    loadStats(database, now, recent, 'storage'),
    loadStats(database, now, recent, 'location'),
    loadStats(database, now, recent, 'cpu'),
  ]);

  const cpuNames = Object.fromEntries(
    market.map((server) => [server.cpuSlug, server.cpu]),
  );

  return { all, cpu, cpuNames, days, location, now, ram, storage, vendor };
};

const newest = (rows: StatRow[]) => {
  const hour = Math.max(...rows.map((row) => row.hour));

  return rows.filter((row) => row.hour === hour);
};

const VENDORS: Array<[string, string, number]> = [
  ['intel', 'Intel', 1],
  ['amd', 'AMD', 2],
];
const STORAGE: Record<string, string> = {
  hdd: 'With HDD',
  nvme: 'NVMe only or with SATA SSD',
  sata: 'SATA SSD only',
};

const SliceTable = ({
  name,
  rows,
  title,
}: {
  name: (key: string) => string;
  rows: StatRow[];
  title: string;
}) => (
  <div className="table-scroll">
    <table>
      <thead>
        <tr>
          <th scope="col">{title}</th>
          <th scope="col">On offer</th>
          <th scope="col">Lowest</th>
          <th scope="col">Median</th>
          <th scope="col">Per GB RAM</th>
          <th scope="col">Per TB</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key}>
            <td className="narrow font-semibold">{name(row.key)}</td>
            <td>{row.count}</td>
            <td>
              <Price net={row.min} />
            </td>
            <td>
              <Price net={row.median} />
            </td>
            <td>
              <Price net={row.perRamGb} />
            </td>
            <td>
              {row.perStorageTb !== null && <Price net={row.perStorageTb} />}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const line = (rows: StatRow[], pick: (row: StatRow) => number) =>
  rows.map((row) => ({ at: row.hour, value: pick(row) }));

const Market = ({ loaderData }: Route.ComponentProps) => {
  const { all, cpu, cpuNames, days, location, now, ram, storage, vendor } =
    loaderData;
  const toShown = usePrice();
  const from = Math.max(now - days * DAY, all[0]?.hour ?? now);

  return (
    <>
      <PageHeader title="Auction market">
        Prices and supply across the whole auction, summarised every hour.
      </PageHeader>
      <nav
        aria-label="Period"
        className="flex gap-1"
      >
        {PERIODS.map((period) => (
          <Link
            aria-current={period === days ? 'true' : undefined}
            className={`rounded-sm px-3 py-2 ${period === days ? 'bg-tag font-semibold text-tag-ink' : 'text-link'}`}
            key={period}
            preventScrollReset
            to={`?days=${period}`}
          >
            {period === 365 ? '1 year' : `${period} days`}
          </Link>
        ))}
      </nav>

      <div className="grid gap-x-6 lg:grid-cols-2">
        <Section title="Servers on offer">
          <div className="rounded-md border border-line bg-surface p-5">
            <StepChart
              format={(value) => String(Math.round(value))}
              from={from}
              series={VENDORS.map(([key, label, color]) => ({
                color,
                label,
                points: line(
                  vendor.filter((row) => row.key === key),
                  ({ count }) => count,
                ),
              }))}
              title="Auction servers on offer by CPU vendor"
              to={now}
            />
          </div>
        </Section>
        <Section title="Median price">
          <div className="rounded-md border border-line bg-surface p-5">
            <StepChart
              format={formatPrice}
              from={from}
              series={VENDORS.map(([key, label, color]) => ({
                color,
                label,
                points: line(
                  vendor.filter((row) => row.key === key),
                  ({ median }) => toShown(median),
                ),
              }))}
              title="Median auction price by CPU vendor"
              to={now}
            />
          </div>
        </Section>
        <Section title="Median price per GB of RAM">
          <div className="rounded-md border border-line bg-surface p-5">
            <StepChart
              format={formatPrice}
              from={from}
              series={[
                {
                  color: 1,
                  label: 'per GB RAM',
                  points: line(all, ({ perRamGb }) => toShown(perRamGb)),
                },
              ]}
              title="Median auction price per GB of RAM"
              to={now}
            />
          </div>
        </Section>
        <Section title="Median price per TB of storage">
          <div className="rounded-md border border-line bg-surface p-5">
            <StepChart
              format={formatPrice}
              from={from}
              series={[
                {
                  color: 1,
                  label: 'per TB',
                  points: line(all, ({ perStorageTb }) =>
                    toShown(perStorageTb ?? 0),
                  ),
                },
              ]}
              title="Median auction price per TB of storage"
              to={now}
            />
          </div>
        </Section>
      </div>

      <Section title="By RAM">
        <SliceTable
          name={(key) => `${key} GB`}
          rows={newest(ram).toSorted((a, b) => Number(a.key) - Number(b.key))}
          title="RAM"
        />
      </Section>
      <Section title="By storage">
        <SliceTable
          name={(key) => STORAGE[key] ?? key}
          rows={newest(storage)}
          title="Storage"
        />
      </Section>
      <Section title="By location">
        <SliceTable
          name={cityOf}
          rows={newest(location)}
          title="Location"
        />
      </Section>
      <Section title="By CPU">
        <SliceTable
          name={(key) => cpuNames[key] ?? key}
          rows={newest(cpu).toSorted((a, b) => b.count - a.count)}
          title="CPU"
        />
      </Section>
    </>
  );
};

export default Market;
