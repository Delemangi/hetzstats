import type { ShouldRevalidateFunctionArgs } from 'react-router';

import { Link, useSearchParams } from 'react-router';

import type { Size } from '@/lib/market.ts';
import type { JudgedServer } from '~/queries/auction.ts';

import { KindTable } from '@/components/memory-tiers.tsx';
import { PageHeader, Section } from '@/components/page.tsx';
import { Price, VerdictLabel } from '@/components/price.tsx';
import { cpuSpec } from '@/data/cpus.ts';
import { cityOf } from '@/data/locations.ts';
import { totalStorage } from '@/lib/auction-filter.ts';
import { totalCost } from '@/lib/cost.ts';
import { drivesOf } from '@/lib/drives.ts';
import { formatPrice } from '@/lib/format.ts';
import { cheapestByNeed } from '@/lib/market.ts';
import { onlyOnRefresh } from '@/lib/only-on-refresh.ts';
import { pageMeta } from '@/lib/page-meta.ts';
import { usePrice, useSettings } from '@/lib/settings.ts';
import { useAutoRefresh } from '@/lib/use-auto-refresh.ts';
import { loadAuction } from '~/queries/auction.ts';
import { loadProducts } from '~/queries/products.ts';
import { toRentalOptions } from '~/queries/rental-options.ts';
import { currentTime, databaseOf } from '~/queries/shared.ts';

import type { Route } from './+types/auction-worth';

const NEEDS: Array<[label: string, size: Size]> = [
  ['4 cores and 16 GB', { cores: 4, disk: 100, ram: 16 }],
  ['64 GB of memory', { cores: 0, disk: 0, ram: 64 }],
  ['128 GB of memory', { cores: 0, disk: 0, ram: 128 }],
  ['16 cores', { cores: 16, disk: 0, ram: 0 }],
  ['8 TB of storage', { cores: 0, disk: 8_000, ram: 0 }],
  ['32 TB of storage', { cores: 0, disk: 32_000, ram: 0 }],
];
const TERMS = [1, 12, 24];
const DEFAULT_TERM = 12;
const PICKS = 3;

export const meta: Route.MetaFunction = () =>
  pageMeta(
    'Is the Hetzner auction worth it right now?',
    'The cheapest Hetzner auction server next to the cheapest new dedicated and cloud server, for memory, cores and storage.',
  );

export const shouldRevalidate = (change: ShouldRevalidateFunctionArgs) =>
  onlyOnRefresh(change);

export const loader = async ({ context }: Route.LoaderArgs) => {
  const database = databaseOf(context);
  const [auction, cloud, dedicated] = await Promise.all([
    loadAuction(database, currentTime()),
    loadProducts(database, 'cloud'),
    loadProducts(database, 'dedicated'),
  ]);

  return { auction, options: toRentalOptions({ auction, cloud, dedicated }) };
};

// Identical servers would fill the list with the same line.
const distinct = (servers: JudgedServer[]) =>
  servers.filter(
    (server, index) =>
      servers.findIndex(({ configKey }) => configKey === server.configKey) ===
      index,
  );

const termText = (months: number) =>
  months === 1 ? '1 month' : `${months} months`;

const fits = (server: JudgedServer, { cores, disk, ram }: Size) =>
  (cpuSpec(server.cpuSlug, server.cpuCount)?.cores ?? cores) >= cores &&
  server.ramGb >= ram &&
  totalStorage(server) >= disk;

const searchFor = ({ cores, disk, ram }: Size) =>
  new URLSearchParams(
    Object.entries({ cores, disk, ram })
      .filter(([, value]) => value > 0)
      .map(([name, value]) => [name, String(value)]),
  ).toString();

const Picks = ({
  label,
  servers,
  size,
}: {
  label: string;
  servers: JudgedServer[];
  size: Size;
}) => (
  <section className="border-t border-line pt-5">
    <h3 className="text-xl">{label}</h3>
    {servers.length === 0 ? (
      <p className="mt-3 text-muted">Nothing in the auction is that large.</p>
    ) : (
      <ol className="mt-2 divide-y divide-line">
        {servers.slice(0, PICKS).map((server) => (
          <li key={server.id}>
            <Link
              className="group grid grid-cols-[1fr_auto] items-center gap-4 py-3"
              to={`/auction/${server.id}`}
            >
              <span className="min-w-0">
                <span className="block truncate font-semibold group-hover:underline">
                  {server.cpu}
                </span>
                <span className="narrow block truncate text-sm text-muted">
                  {server.ramGb} GB, {drivesOf(server)},{' '}
                  {cityOf(server.location)}
                </span>
              </span>
              <span className="text-end">
                <span className="block font-semibold">
                  <Price
                    ipv4={server.ipv4Price}
                    net={server.price}
                  />
                </span>
                <span className="block text-sm">
                  {server.isBargain ? (
                    <span className="font-medium text-cheaper">Bargain</span>
                  ) : (
                    server.guidance !== null && (
                      <VerdictLabel verdict={server.guidance.verdict} />
                    )
                  )}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    )}
    {servers.length > 0 && (
      <p className="mt-3">
        <Link
          className="text-link"
          to={`/auction?${searchFor(size)}`}
        >
          Show all that fit in the auction
        </Link>
      </p>
    )}
  </section>
);

const AuctionWorth = ({ loaderData }: Route.ComponentProps) => {
  const { auction, options } = loaderData;
  const [params, setParams] = useSearchParams();
  const { settings } = useSettings();
  const toShown = usePrice();
  const asked = Number(params.get('months'));
  const months = TERMS.includes(asked) ? asked : DEFAULT_TERM;
  const tiers = cheapestByNeed(options, NEEDS, months, settings.hasIpv4);
  const wins = tiers.filter(({ winner }) => winner === 'Auction');
  const [largest] = wins
    .map(({ best, label }) => {
      const other = best.Dedicated ?? best.Cloud;

      return {
        label,
        saving:
          other === undefined || best.Auction === undefined
            ? 0
            : (totalCost(other, months, settings.hasIpv4) -
                totalCost(best.Auction, months, settings.hasIpv4)) /
              months,
      };
    })
    .toSorted((a, b) => b.saving - a.saving);

  useAutoRefresh();

  return (
    <>
      <PageHeader title="Is the auction worth it right now?">
        {`The auction is the cheapest way to get ${wins.length} of these ${tiers.length} things today.`}
        {largest !== undefined &&
          largest.saving > 0 &&
          ` For ${largest.label} it saves the most: ${formatPrice(toShown(largest.saving))} a month against a new server.`}
      </PageHeader>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted">Rent it for</span>
        {TERMS.map((term) => (
          <button
            aria-pressed={term === months}
            className="chip text-sm"
            key={term}
            onClick={() => {
              setParams(term === DEFAULT_TERM ? {} : { months: String(term) }, {
                preventScrollReset: true,
                replace: true,
              });
            }}
            type="button"
          >
            {termText(term)}
          </button>
        ))}
      </div>
      <KindTable
        heading="You need at least"
        kinds={['Auction', 'Dedicated', 'Cloud']}
        months={months}
        rows={tiers.map(({ best, label, winner }) => ({
          best,
          key: label,
          label: <strong className="narrow text-lg">{label}</strong>,
          winner,
        }))}
      />
      <p className="mt-4 max-w-prose text-sm text-muted">
        {`Average price per month over ${termText(months)}, with the setup fee of a new dedicated server spread over that time. The cheapest is green. Cloud cores are shared or dedicated vCPUs, and auction hardware is used and older.`}
      </p>

      <Section
        intro="The three cheapest different servers for each need, with how their price compares with what that server usually costs."
        title="Best picks in the auction"
      >
        <div className="grid gap-x-12 gap-y-10 md:grid-cols-2 xl:grid-cols-3">
          {NEEDS.map(([label, size]) => (
            <Picks
              key={label}
              label={label}
              servers={distinct(auction.filter((server) => fits(server, size)))}
              size={size}
            />
          ))}
        </div>
      </Section>
    </>
  );
};

export default AuctionWorth;
