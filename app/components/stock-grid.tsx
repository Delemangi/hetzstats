import { Link } from 'react-router';

import type { ProductWithOffers } from '~/queries/products.ts';

import { cityOf, LOCATION_ORDER } from '@/data/locations.ts';

const stateOf = (product: ProductWithOffers, location: string) => {
  const offer = product.offers.find((item) => item.location === location);

  if (offer === undefined || offer.priceMonthly === null) {
    return { className: '', text: 'not sold here' };
  }

  return offer.available === 1
    ? { className: 'led size-2.5 led-good', text: 'in stock' }
    : {
        className: 'led size-2.5 led-out',
        text: 'sold out',
      };
};

// Every cloud type against every location, small enough to take in at once.
export const StockGrid = ({ products }: { products: ProductWithOffers[] }) => (
  <div className="relative overflow-x-auto pb-1">
    <table className="w-full min-w-3xl table-fixed border-collapse">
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
              className="h-16 pb-2 align-bottom font-normal"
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
          <tr
            className="h-9 border-t border-line hover:bg-surface"
            key={location}
          >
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
                  className="p-0 text-center"
                  key={product.id}
                >
                  <span
                    className={`inline-block ${className}`}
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
