import type { ShouldRevalidateFunctionArgs } from 'react-router';

import { Link } from 'react-router';

import { PageHeader } from '@/components/page.tsx';
import { Price } from '@/components/price.tsx';
import { cityOf } from '@/data/locations.ts';
import { meetsNeed } from '@/lib/market.ts';
import { onlyOnRefresh } from '@/lib/only-on-refresh.ts';
import { pageMeta } from '@/lib/page-meta.ts';
import { useNeed } from '@/lib/use-need.ts';
import { loadProducts } from '~/queries/products.ts';
import { loadRentalOptions } from '~/queries/rental-options.ts';
import { currentTime, databaseOf } from '~/queries/shared.ts';

import type { Route } from './+types/dedicated';

const TERMS = [1, 3, 6, 12, 24, 36];
export const shouldRevalidate = (change: ShouldRevalidateFunctionArgs) =>
  onlyOnRefresh(change);
const IPV4 = 1.7;
const PERCENT = 100;

export const meta: Route.MetaFunction = () =>
  pageMeta(
    'Hetzner dedicated server prices and setup fees',
    'Every standard Hetzner dedicated server with monthly price, setup fee, what the first year really costs, and a cheaper auction server if there is one.',
  );

export const loader = async ({ context }: Route.LoaderArgs) => {
  const database = databaseOf(context);
  const [products, options] = await Promise.all([
    loadProducts(database, 'dedicated'),
    loadRentalOptions(database, currentTime()),
  ]);
  const auction = options
    .filter(({ kind }) => kind === 'Auction')
    .toSorted((a, b) => a.monthly - b.monthly);

  return products
    .map(({ id, name, offers, specs }) => {
      const monthly = offers[0]?.priceMonthly ?? 0;
      const setup = offers[0]?.setup ?? 0;
      const need = {
        cores: specs.cores ?? 0,
        disk: specs.diskGb ?? 0,
        ram: specs.ramGb ?? 0,
      };

      return {
        // At least as large in every way, so it can stand in for this model.
        // Models with a GPU have no fair match, since auction GPUs differ.
        alternative: specs.gpu
          ? null
          : (auction.find(
              (option) => option.cores !== null && meetsNeed(option, need),
            ) ?? null),
        id,
        locations: offers.map(({ location }) => location),
        monthly,
        name,
        setup,
        specs,
      };
    })
    .toSorted((a, b) => a.monthly - b.monthly);
};

const Dedicated = ({ loaderData }: Route.ComponentProps) => {
  const { need, set } = useNeed();
  const months = TERMS.includes(need.months) ? need.months : 12;
  const term = months === 1 ? '1 month' : `${months} months`;
  const models = loaderData.map((model) => ({
    ...model,
    effective: model.monthly + model.setup / months,
  }));
  const highest = Math.max(...models.map(({ effective }) => effective), 1);
  type Row = (typeof models)[number];
  // The row a headline figure comes from, so it can share its IPv4 address
  // out over the same cores or memory.
  const cheapestBy = (pick: (row: Row) => number) =>
    models.toSorted((a, b) => pick(a) - pick(b)).at(0);
  const perCore = cheapestBy(
    ({ effective, specs }) => effective / (specs.cores ?? 1),
  );
  const perGb = cheapestBy(
    ({ effective, specs }) => effective / (specs.ramGb ?? 1),
  );
  const beaten = models.filter(
    ({ alternative, effective }) =>
      alternative !== null && alternative.monthly < effective,
  ).length;

  return (
    <>
      <PageHeader
        figures={[
          { label: 'Models', note: 'on sale', value: models.length },
          {
            label: 'Cheapest',
            note: 'per month, plus setup',
            value: (
              <Price
                ipv4={IPV4}
                net={cheapestBy(({ monthly }) => monthly)?.monthly ?? 0}
              />
            ),
          },
          {
            label: 'Cheapest core',
            note: `monthly over ${term}`,
            value: (
              <Price
                ipv4={IPV4 / (perCore?.specs.cores ?? 1)}
                net={(perCore?.effective ?? 0) / (perCore?.specs.cores ?? 1)}
              />
            ),
          },
          {
            label: 'Cheapest GB of memory',
            note: `monthly over ${term}`,
            value: (
              <Price
                ipv4={IPV4 / (perGb?.specs.ramGb ?? 1)}
                net={(perGb?.effective ?? 0) / (perGb?.specs.ramGb ?? 1)}
              />
            ),
          },
          {
            label: 'Beaten by the auction',
            note: 'on price, for the same size',
            tone: 'good',
            value: beaten,
          },
        ]}
        title="Dedicated servers"
      >
        New servers at fixed prices. Compare the monthly cost including the
        one-time setup fee.
      </PageHeader>

      <label className="flex items-center gap-3">
        Rent it for
        <select
          className="field"
          onChange={(event) => {
            set('months', event.target.value);
          }}
          value={months}
        >
          {TERMS.map((value) => (
            <option
              key={value}
              value={value}
            >
              {value === 1 ? '1 month' : `${value} months`}
            </option>
          ))}
        </select>
      </label>
      <div className="table-scroll mt-4">
        <table>
          <thead>
            <tr>
              <th scope="col">Model</th>
              <th
                className="max-md:hidden"
                scope="col"
              >
                Memory
              </th>
              <th
                className="max-md:hidden"
                scope="col"
              >
                Storage
              </th>
              <th
                className="number"
                scope="col"
              >
                Per month
              </th>
              <th
                className="number max-md:hidden"
                scope="col"
              >
                Setup fee
              </th>
              <th
                className="w-1/5 whitespace-nowrap"
                scope="col"
              >
                Avg. / month
              </th>
              <th scope="col">In the auction, as large or larger</th>
            </tr>
          </thead>
          <tbody>
            {models.map(
              ({
                alternative,
                effective,
                id,
                locations,
                monthly,
                name,
                setup,
                specs,
              }) => (
                <tr key={id}>
                  <th
                    className="min-w-32 md:min-w-48"
                    scope="row"
                  >
                    <Link
                      className="text-lg font-semibold hover:underline"
                      to={`/${id.replace(':', '/')}`}
                    >
                      {name}
                    </Link>
                    <span className="narrow block text-sm text-muted">
                      {specs.cpu}, {specs.cores} cores
                      {specs.gpu ? `, ${specs.gpu}` : ''}
                    </span>
                    <span className="narrow block text-sm font-normal md:hidden">
                      {specs.ramGb} GB, {specs.storage}, <Price net={setup} />{' '}
                      setup
                    </span>
                    <span className="narrow block text-sm text-muted">
                      {locations.map(cityOf).join(', ')}
                    </span>
                  </th>
                  <td className="whitespace-nowrap font-semibold max-md:hidden">
                    {specs.ramGb} GB
                  </td>
                  <td className="narrow min-w-36 max-md:hidden">
                    {specs.storage}
                  </td>
                  <td className="number text-lg font-medium">
                    <Price
                      ipv4={IPV4}
                      net={monthly}
                    />
                  </td>
                  <td className="number max-md:hidden">
                    <Price net={setup} />
                  </td>
                  <td className="min-w-28">
                    <span className="flex h-2.5 gap-0.5">
                      <span
                        className="rounded-s-xs bg-(--bar)"
                        style={{ width: `${(monthly / highest) * PERCENT}%` }}
                        title="Monthly price"
                      />
                      <span
                        className="rounded-e-xs bg-(--bar) opacity-45"
                        style={{
                          width: `${(setup / months / highest) * PERCENT}%`,
                        }}
                        title={`Setup fee spread over ${term}`}
                      />
                    </span>
                    <span className="mt-1 block text-sm">
                      <Price
                        ipv4={IPV4}
                        net={effective}
                      />
                    </span>
                  </td>
                  <td className="min-w-44">
                    {alternative === null ? (
                      <span className="text-sm text-muted">
                        {specs.gpu
                          ? 'Not comparable, has a GPU'
                          : 'None on offer'}
                      </span>
                    ) : (
                      <Link
                        className="group block"
                        to={alternative.href}
                      >
                        <span
                          className={`font-semibold ${alternative.monthly < effective ? 'text-cheaper' : ''}`}
                        >
                          <Price
                            ipv4={alternative.ipv4}
                            net={alternative.monthly}
                          />
                          {`, ${Math.abs((alternative.monthly / effective - 1) * PERCENT).toFixed(0)}% ${alternative.monthly < effective ? 'less' : 'more'}`}
                        </span>
                        <span className="narrow block text-sm text-muted group-hover:underline">
                          {alternative.name}
                        </span>
                      </Link>
                    )}
                  </td>
                </tr>
              ),
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-6 max-w-[65ch] text-muted">
        The lighter part of each bar shows the setup fee spread over {term}.
        Auction servers have no setup fee but older CPUs, so fewer new cores can
        still be faster.
      </p>
    </>
  );
};

export default Dedicated;
