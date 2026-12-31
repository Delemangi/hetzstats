import { Link } from 'react-router';

import type { ProductWithOffers } from '~/queries/products.ts';

import { cityOf, LOCATION_ORDER } from '@/data/locations.ts';

const stateOf = (product: ProductWithOffers, location: string) => {
  const offer = product.offers.find((item) => item.location === location);

  if (offer === undefined || offer.priceMonthly === null) {
    return { className: 'bg-transparent', text: 'not sold here' };
  }

  return offer.available === 1
    ? { className: 'bg-cheaper', text: 'in stock' }
    : {
        className: 'bg-transparent ring-2 ring-inset ring-dearer/70',
        text: 'sold out',
      };
};

// Every cloud type against every location, small enough to take in at once.
export const StockGrid = ({ products }: { products: ProductWithOffers[] }) => (
  <div className="relative overflow-x-auto pb-1">
    <table className="w-full min-w-3xl table-fixed border-separate border-spacing-1">
      <caption className="sr-only">Cloud stock by type and location</caption>
      <thead>
        <tr>
          <th
            className="w-24"
            scope="col"
          >
            <span className="sr-only">Location</span>
          </th>
          {products.map(({ id, name }) => (
            <th
              className="h-14 align-bottom font-normal"
              key={id}
              scope="col"
            >
              <Link
                className="narrow inline-block rotate-180 text-sm [writing-mode:vertical-rl] hover:underline"
                to={`/${id.replace(':', '/')}`}
              >
                {name}
              </Link>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {LOCATION_ORDER.map((location) => (
          <tr key={location}>
            <th
              className="narrow text-start text-sm font-normal text-muted"
              scope="row"
            >
              {cityOf(location)}
            </th>
            {products.map((product) => {
              const { className, text } = stateOf(product, location);

              return (
                <td
                  className="p-0"
                  key={product.id}
                >
                  <span
                    className={`block h-6 rounded-xs ${className}`}
                    title={`${product.name} in ${cityOf(location)}: ${text}`}
                  >
                    <span className="sr-only">{text}</span>
                  </span>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);
