import { Link, useSearchParams } from 'react-router';

import { PageHeader } from '@/components/page.tsx';
import { Price } from '@/components/price.tsx';
import { cityOf } from '@/data/locations.ts';
import { totalCost } from '@/lib/cost.ts';
import { pageMeta } from '@/lib/page-meta.ts';
import { useSettings } from '@/lib/settings.ts';
import { loadRentalOptions } from '~/queries/rental-options.ts';
import { currentTime, databaseOf } from '~/queries/shared.ts';

import type { Route } from './+types/compare';

export const meta: Route.MetaFunction = () =>
  pageMeta(
    'Compare Hetzner cloud, dedicated and auction servers by total cost',
    'Say what you need and for how long. See the cheapest Hetzner server including setup fees.',
  );

export const loader = async ({ context }: Route.LoaderArgs) => ({
  options: await loadRentalOptions(databaseOf(context), currentTime()),
});

const FIELDS = [
  { fallback: 12, label: 'Months', name: 'months' },
  { fallback: 4, label: 'Cores at least', name: 'cores' },
  { fallback: 16, label: 'GB RAM at least', name: 'ram' },
  { fallback: 100, label: 'GB storage at least', name: 'disk' },
] as const;
const KINDS = ['Cloud', 'Dedicated', 'Auction'] as const;
const SHOWN = 30;

const Compare = ({ loaderData }: Route.ComponentProps) => {
  const [params, setParams] = useSearchParams();
  const { settings } = useSettings();

  const read = (name: string, fallback: number) => {
    const raw = params.get(name);
    const value = Number(raw);

    return raw === null || !Number.isFinite(value) || value < 0
      ? fallback
      : value;
  };

  const months = Math.max(1, read('months', 12));
  const cores = read('cores', 4);
  const ram = read('ram', 16);
  const disk = read('disk', 100);
  const hidden = new Set((params.get('without') ?? '').split(','));

  const set = (name: string, value: string) => {
    setParams(
      (previous) => {
        previous.set(name, value);

        return previous;
      },
      { preventScrollReset: true, replace: true },
    );
  };

  const matches = loaderData.options
    .filter(
      (option) =>
        !hidden.has(option.kind) &&
        // An unknown core count is shown rather than silently dropped.
        (option.cores === null || option.cores >= cores) &&
        option.ramGb >= ram &&
        option.diskGb >= disk,
    )
    .toSorted(
      (a, b) =>
        totalCost(a, months, settings.hasIpv4) -
        totalCost(b, months, settings.hasIpv4),
    );

  return (
    <>
      <PageHeader title="Compare total cost">
        Setup fees make a cheap monthly price expensive for short rentals. This
        ranks everything you can order now by what you pay in total.
      </PageHeader>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {FIELDS.map(({ fallback, label, name }) => (
          <label
            className="flex flex-col gap-1 text-sm"
            key={name}
          >
            {label}
            <input
              className="field text-base"
              inputMode="numeric"
              min={name === 'months' ? 1 : 0}
              onChange={(event) => {
                set(name, event.target.value);
              }}
              type="number"
              value={params.get(name) ?? fallback}
            />
          </label>
        ))}
      </div>
      <fieldset className="mb-4 mt-3 flex flex-wrap items-center gap-x-6">
        <legend className="sr-only">Kinds of server</legend>
        {KINDS.map((kind) => (
          <label
            className="flex min-h-10 cursor-pointer items-center gap-2"
            key={kind}
          >
            <input
              checked={!hidden.has(kind)}
              className="size-4 accent-(--link)"
              onChange={(event) => {
                set(
                  'without',
                  KINDS.filter((other) =>
                    other === kind ? !event.target.checked : hidden.has(other),
                  ).join(','),
                );
              }}
              type="checkbox"
            />
            {kind}
          </label>
        ))}
        <p
          aria-live="polite"
          className="ms-auto"
        >
          {matches.length > SHOWN
            ? `${SHOWN} cheapest of ${matches.length} matches`
            : `${matches.length} matches`}
        </p>
      </fieldset>

      {matches.length === 0 ? (
        <p className="rounded-md border border-line bg-surface p-6">
          Nothing on offer is that large. Lower one of the minimums.
        </p>
      ) : (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Server</th>
                <th scope="col">Kind</th>
                <th scope="col">Cores</th>
                <th scope="col">RAM</th>
                <th scope="col">Storage</th>
                <th scope="col">Per month</th>
                <th scope="col">Setup</th>
                <th scope="col">
                  {months === 1 ? 'Total, 1 month' : `Total, ${months} months`}
                </th>
                <th scope="col">Location</th>
              </tr>
            </thead>
            <tbody>
              {matches.slice(0, SHOWN).map((option) => (
                <tr key={option.id}>
                  <th scope="row">
                    <Link
                      className="text-link narrow text-base font-semibold"
                      to={option.href}
                    >
                      {option.name}
                    </Link>
                  </th>
                  <td>{option.kind}</td>
                  <td className="whitespace-nowrap">
                    {option.cores ?? 'Not known'}
                    {option.kind === 'Cloud' && ' vCPU'}
                  </td>
                  <td className="whitespace-nowrap">{option.ramGb} GB</td>
                  <td className="narrow min-w-32">{option.storage}</td>
                  <td>
                    <Price
                      ipv4={option.ipv4}
                      net={option.monthly}
                    />
                  </td>
                  <td>
                    <Price net={option.setup} />
                  </td>
                  <td className="font-semibold">
                    <Price net={totalCost(option, months, settings.hasIpv4)} />
                  </td>
                  <td className="narrow">
                    {option.locations.map(cityOf).join(', ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-4 max-w-3xl text-muted">
        A vCPU is a share of a physical core, or one thread of it, so four vCPUs
        do less work than four dedicated cores.
      </p>
    </>
  );
};

export default Compare;
