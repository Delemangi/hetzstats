import { Link } from 'react-router';

import { PageHeader } from '@/components/page.tsx';
import { Price } from '@/components/price.tsx';
import { cityOf } from '@/data/locations.ts';
import { pageMeta } from '@/lib/page-meta.ts';
import { loadProducts } from '~/queries/products.ts';
import { databaseOf } from '~/queries/shared.ts';

import type { Route } from './+types/dedicated';

export const meta: Route.MetaFunction = () =>
  pageMeta(
    'Hetzner dedicated server prices and setup fees',
    'Every standard Hetzner dedicated server with monthly price, setup fee and what the first year really costs.',
  );

export const loader = async ({ context }: Route.LoaderArgs) => ({
  products: await loadProducts(databaseOf(context), 'dedicated'),
});

const MONTHS = 12;

const Dedicated = ({ loaderData }: Route.ComponentProps) => (
  <>
    <PageHeader title="Dedicated servers">
      New servers at fixed prices. The setup fee is paid once, so the first year
      costs more than twelve times the monthly price.
    </PageHeader>
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th scope="col">Model</th>
            <th scope="col">CPU</th>
            <th scope="col">RAM</th>
            <th scope="col">Storage</th>
            <th scope="col">Per month</th>
            <th scope="col">Setup fee</th>
            <th scope="col">Per month in year one</th>
            <th scope="col">Locations</th>
          </tr>
        </thead>
        <tbody>
          {loaderData.products
            .toSorted(
              (a, b) =>
                (a.offers[0]?.priceMonthly ?? 0) -
                (b.offers[0]?.priceMonthly ?? 0),
            )
            .map(({ id, name, offers, specs }) => {
              const monthly = offers[0]?.priceMonthly ?? 0;
              const setup = offers[0]?.setup ?? 0;

              return (
                <tr key={id}>
                  <th scope="row">
                    <Link
                      className="text-link text-base font-semibold"
                      to={`/${id.replace(':', '/')}`}
                    >
                      {name}
                    </Link>
                  </th>
                  <td className="narrow min-w-44">
                    {specs.cpu}
                    <br />
                    <span className="text-muted">
                      {specs.cores} cores
                      {specs.gpu ? `, ${specs.gpu}` : ''}
                    </span>
                  </td>
                  <td className="whitespace-nowrap">{specs.ramGb} GB</td>
                  <td className="narrow min-w-40">{specs.storage}</td>
                  <td className="font-semibold">
                    <Price
                      ipv4={1.7}
                      net={monthly}
                    />
                  </td>
                  <td>
                    <Price net={setup} />
                  </td>
                  <td>
                    <Price
                      ipv4={1.7}
                      net={monthly + setup / MONTHS}
                    />
                  </td>
                  <td className="narrow">
                    {offers.map(({ location }) => cityOf(location)).join(', ')}
                  </td>
                </tr>
              );
            })}
        </tbody>
      </table>
    </div>
  </>
);

export default Dedicated;
