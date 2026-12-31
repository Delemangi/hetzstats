import { PageHeader } from '@/components/page.tsx';
import { Price } from '@/components/price.tsx';
import { cityOf } from '@/data/locations.ts';
import { formatPercent } from '@/lib/format.ts';
import { pageMeta } from '@/lib/page-meta.ts';
import { loadProducts } from '~/queries/products.ts';
import { databaseOf } from '~/queries/shared.ts';

import type { Route } from './+types/extras';

export const meta: Route.MetaFunction = () =>
  pageMeta(
    'Hetzner IPv4, volume, snapshot and load balancer prices',
    'Current prices for everything you can add to a Hetzner Cloud server.',
  );

export const loader = async ({ context }: Route.LoaderArgs) => ({
  products: await loadProducts(databaseOf(context), 'addon'),
});

const Extras = ({ loaderData }: Route.ComponentProps) => (
  <>
    <PageHeader title="Extras">
      Prices for what you add to a cloud server. Changes appear in the change
      log.
    </PageHeader>
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th scope="col">Product</th>
            <th scope="col">Location</th>
            <th scope="col">Per month</th>
            <th scope="col">Unit</th>
          </tr>
        </thead>
        <tbody>
          {loaderData.products.flatMap(({ id, name, offers, specs }) =>
            [...Map.groupBy(offers, ({ priceMonthly }) => priceMonthly)].map(
              ([price, group]) => (
                <tr key={`${id}-${price}`}>
                  <th scope="row">
                    <span className="text-base font-semibold text-ink">
                      {name}
                    </span>
                  </th>
                  <td>
                    {group.length === offers.length
                      ? 'All locations'
                      : group
                          .map(({ location }) => cityOf(location))
                          .join(', ')}
                  </td>
                  <td className="font-semibold">
                    {id === 'addon:backup' ? (
                      formatPercent(price ?? 0)
                    ) : (
                      <Price net={price ?? 0} />
                    )}
                  </td>
                  <td>{specs.unit}</td>
                </tr>
              ),
            ),
          )}
        </tbody>
      </table>
    </div>
  </>
);

export default Extras;
