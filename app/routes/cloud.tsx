import { Link } from 'react-router';

import { PageHeader } from '@/components/page.tsx';
import { Price } from '@/components/price.tsx';
import { cityOf, LOCATION_ORDER } from '@/data/locations.ts';
import { formatDateTime, formatGb } from '@/lib/format.ts';
import { pageMeta } from '@/lib/page-meta.ts';
import { loadProducts } from '~/queries/products.ts';
import { currentTime, databaseOf } from '~/queries/shared.ts';

import type { Route } from './+types/cloud';

export const meta: Route.MetaFunction = () =>
  pageMeta(
    'Hetzner Cloud prices and stock by location',
    'Every Hetzner Cloud server type with its price and availability in each location, checked every minute.',
  );

export const loader = async ({ context }: Route.LoaderArgs) => ({
  now: currentTime(),
  products: await loadProducts(databaseOf(context), 'cloud'),
});

type ProductOffer = Awaited<
  ReturnType<typeof loadProducts>
>[number]['offers'][number];

const byName = new Intl.Collator('en');

const CATEGORIES: Array<[string, string, string]> = [
  [
    'cost_optimized',
    'Cost-Optimized',
    'Shared CPU on older or Arm hardware. Often sold out.',
  ],
  ['regular_purpose', 'Regular Performance', 'Shared AMD CPU.'],
  ['general_purpose', 'General Purpose', 'Dedicated AMD CPU.'],
];

const OfferCell = ({
  location,
  offers,
}: {
  location: string;
  offers: ProductOffer[];
}) => {
  const offer = offers.find((item) => item.location === location);

  if (offer === undefined || offer.priceMonthly === null) {
    return (
      <td>
        <span className="sr-only">Not sold here</span>
      </td>
    );
  }

  const price = (
    <Price
      ipv4={0.5}
      net={offer.priceMonthly}
    />
  );

  return (
    <td>
      {offer.available === 1 ? (
        <span className="font-semibold">{price}</span>
      ) : (
        <s className="text-muted">
          <span className="sr-only">Sold out: </span>
          {price}
        </s>
      )}
    </td>
  );
};

const Cloud = ({ loaderData }: Route.ComponentProps) => {
  const { now, products } = loaderData;
  const known = new Set(CATEGORIES.map(([id]) => id));
  const groups = [
    ...CATEGORIES,
    ...[...new Set(products.map(({ specs }) => specs.category ?? ''))]
      .filter((id) => !known.has(id))
      .map((id): [string, string, string] => [id, id, '']),
  ];

  return (
    <>
      <PageHeader title="Cloud prices and stock">
        Monthly prices per location. Crossed-out prices are sold out there. Data
        from {formatDateTime(now)}.
      </PageHeader>
      {groups.map(([id, title, text]) => {
        const rows = products
          .filter(({ specs }) => specs.category === id)
          .toSorted(
            (a, b) =>
              byName.compare(a.specs.arch ?? '', b.specs.arch ?? '') ||
              (a.specs.ramGb ?? 0) - (b.specs.ramGb ?? 0),
          );

        return rows.length === 0 ? null : (
          <section
            className="mb-10"
            key={id}
          >
            <h2 className="text-xl">{title}</h2>
            <p className="mb-3 text-muted">{text}</p>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Type</th>
                    <th scope="col">Size</th>
                    {LOCATION_ORDER.map((location) => (
                      <th
                        key={location}
                        scope="col"
                      >
                        {cityOf(location)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ id: productId, name, offers, specs }) => (
                    <tr key={productId}>
                      <th scope="row">
                        <Link
                          className="text-link text-base font-semibold"
                          to={`/${productId.replace(':', '/')}`}
                        >
                          {name}
                        </Link>
                      </th>
                      <td className="narrow whitespace-nowrap">
                        {specs.cores} vCPU{specs.arch === 'arm' ? ' Arm' : ''},{' '}
                        {specs.ramGb} GB, {formatGb(specs.diskGb ?? 0)}
                      </td>
                      {LOCATION_ORDER.map((location) => (
                        <OfferCell
                          key={location}
                          location={location}
                          offers={offers}
                        />
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
      <p className="max-w-3xl text-muted">
        Stock comes from Hetzner&apos;s own API, which calls it an indicator and
        not a guarantee. New accounts can also have lower limits.
      </p>
    </>
  );
};

export default Cloud;
