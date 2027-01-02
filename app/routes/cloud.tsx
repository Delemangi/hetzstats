import type { ShouldRevalidateFunctionArgs } from 'react-router';

import { Link, useSearchParams } from 'react-router';

import type { Offer, ProductWithOffers } from '~/queries/products.ts';

import { PageHeader } from '@/components/page.tsx';
import { Price } from '@/components/price.tsx';
import { StockGrid } from '@/components/stock-grid.tsx';
import { cityOf, LOCATION_ORDER } from '@/data/locations.ts';
import { formatDuration, formatGb } from '@/lib/format.ts';
import { onlyOnRefresh } from '@/lib/only-on-refresh.ts';
import { pageMeta } from '@/lib/page-meta.ts';
import { useAutoRefresh } from '@/lib/use-auto-refresh.ts';
import { loadProducts, loadStockSince } from '~/queries/products.ts';
import { currentTime, databaseOf } from '~/queries/shared.ts';

import type { Route } from './+types/cloud';

const IPV4 = 0.5;
const PERCENT = 100;

export const meta: Route.MetaFunction = () =>
  pageMeta(
    'Hetzner Cloud prices and stock by location',
    'Every Hetzner Cloud server type with its price and availability in each location, checked every minute.',
  );

export const shouldRevalidate = (change: ShouldRevalidateFunctionArgs) =>
  onlyOnRefresh(change);

export const loader = async ({ context }: Route.LoaderArgs) => {
  const database = databaseOf(context);
  const [products, stockSince] = await Promise.all([
    loadProducts(database, 'cloud'),
    loadStockSince(database),
  ]);

  return { now: currentTime(), products, stockSince };
};

const CATEGORIES: Array<[string, string, string]> = [
  [
    'cost_optimized',
    'Cost-Optimized',
    'Shared CPU on older or Arm hardware. Often sold out.',
  ],
  ['regular_purpose', 'Regular Performance', 'Shared AMD CPU.'],
  ['general_purpose', 'General Purpose', 'Dedicated AMD CPU.'],
];

const isSold = (offer: Offer) => offer.priceMonthly !== null;
const isInStock = (offer: Offer) => isSold(offer) && offer.available === 1;

// The lowest price in stock, or the lowest listed when sold out everywhere.
const lowestPrice = ({ offers }: ProductWithOffers) => {
  const stocked = offers.filter(isInStock);

  return Math.min(
    ...(stocked.length > 0 ? stocked : offers.filter(isSold)).map(
      ({ priceMonthly }) => priceMonthly ?? 0,
    ),
  );
};

const perUnit = (product: ProductWithOffers, unit: 'cores' | 'ramGb') =>
  lowestPrice(product) / (product.specs[unit] ?? 1);

const SORTS: Record<string, [string, (product: ProductWithOffers) => number]> =
  {
    core: ['Cheapest per vCPU', (product) => perUnit(product, 'cores')],
    price: ['Lowest price', lowestPrice],
    ram: ['Cheapest per GB memory', (product) => perUnit(product, 'ramGb')],
    size: ['Size', ({ specs }) => specs.ramGb ?? 0],
  };

const CHOICES: Array<[name: string, choices: Array<[string, string]>]> = [
  [
    'arch',
    [
      ['x86', 'x86'],
      ['arm', 'Arm'],
    ],
  ],
  [
    'cpu',
    [
      ['shared', 'Shared CPU'],
      ['dedicated', 'Dedicated CPU'],
    ],
  ],
  ['stock', [['1', 'In stock only']]],
];

const OfferCell = ({
  isLowest,
  now,
  offer,
  since,
}: {
  isLowest: boolean;
  now: number;
  offer: Offer | undefined;
  since: number | undefined;
}) => {
  if (offer === undefined || offer.priceMonthly === null) {
    return (
      <td>
        <span className="sr-only">Not sold here</span>
      </td>
    );
  }

  const price = (
    <Price
      ipv4={IPV4}
      net={offer.priceMonthly}
    />
  );

  return (
    <td className="narrow whitespace-nowrap">
      {offer.available === 1 ? (
        <span className="flex items-center gap-2">
          <span className="led led-good" />
          <span className="sr-only">In stock: </span>
          <span className={isLowest ? 'best font-medium' : ''}>{price}</span>
        </span>
      ) : (
        <span className="flex items-center gap-2 text-muted">
          <span className="led led-out" />
          <span>
            <span className="sr-only">Sold out: </span>
            <s>{price}</s>
            {since !== undefined && (
              <span className="block text-xs">
                {`sold out for ${formatDuration(now - since)}`}
              </span>
            )}
          </span>
        </span>
      )}
    </td>
  );
};

const Cloud = ({ loaderData }: Route.ComponentProps) => {
  const { now, products, stockSince } = loaderData;
  const [params, setParams] = useSearchParams();

  useAutoRefresh();

  const sortKey = params.get('sort') ?? 'size';
  const [, sortBy] = SORTS[sortKey] ?? ['', lowestPrice];
  const setParam = (name: string, value: string) => {
    setParams(
      (previous) => {
        if (value === '') {
          previous.delete(name);
        } else {
          previous.set(name, value);
        }

        return previous;
      },
      { preventScrollReset: true, replace: true },
    );
  };

  const shown = products
    .filter(
      ({ offers: places, specs }) =>
        [null, specs.arch].includes(params.get('arch')) &&
        [null, specs.cpuType].includes(params.get('cpu')) &&
        (params.get('stock') !== '1' || places.some(isInStock)),
    )
    .toSorted((a, b) => sortBy(a) - sortBy(b));
  const known = new Set(CATEGORIES.map(([id]) => id));
  const groups = [
    ...CATEGORIES,
    ...[...new Set(products.map(({ specs }) => specs.category ?? ''))]
      .filter((id) => !known.has(id))
      .map((id): [string, string, string] => [id, id, '']),
  ].map(([id, title, text]) => ({
    id,
    rows: shown.filter(({ specs }) => (specs.category ?? '') === id),
    text,
    title,
  }));

  const offers = products.flatMap((product) => product.offers.filter(isSold));
  const inStock = offers.filter(isInStock);
  const soldOut = products.filter(
    (product) => !product.offers.some(isInStock),
  ).length;
  const stocked = products.filter((product) => product.offers.some(isInStock));
  const cheapestPer = (unit: 'cores' | 'ramGb') =>
    stocked.toSorted((a, b) => perUnit(a, unit) - perUnit(b, unit)).at(0);
  const perCore = cheapestPer('cores');
  const perGb = cheapestPer('ramGb');

  return (
    <>
      <PageHeader
        figures={[
          {
            label: 'In stock',
            note: `of ${offers.length} type and location pairs`,
            tone: 'good',
            value: inStock.length,
          },
          {
            label: 'Sold out everywhere',
            note: `of ${products.length} types`,
            value: soldOut,
          },
          {
            label: 'Cheapest vCPU',
            note: 'per month, in stock',
            value: perCore !== undefined && (
              <Price
                ipv4={IPV4 / (perCore.specs.cores ?? 1)}
                net={perUnit(perCore, 'cores')}
              />
            ),
          },
          {
            label: 'Cheapest GB of memory',
            note: 'per month, in stock',
            value: perGb !== undefined && (
              <Price
                ipv4={IPV4 / (perGb.specs.ramGb ?? 1)}
                net={perUnit(perGb, 'ramGb')}
              />
            ),
          },
        ]}
        title="Cloud prices and stock"
      >
        Every server type in every location, checked once a minute. The cheapest
        location in stock is highlighted.
      </PageHeader>
      <h2 className="mb-1 mt-12 text-lg">Stock at a glance</h2>
      <p className="mb-4 text-muted">
        A lit dot is in stock, a ring is sold out, and nothing means it is not
        sold there. Select a dot or ring for prices and alerts.
      </p>
      <StockGrid products={products} />
      <h2 className="mb-4 mt-12 text-lg">Types in stock by location</h2>
      <ul className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 lg:grid-cols-6">
        {LOCATION_ORDER.map((location) => {
          const here = offers.filter((offer) => offer.location === location);
          const count = here.filter(isInStock).length;
          if (here.length === 0) return null;

          return (
            <li key={location}>
              <span className="flex items-baseline justify-between gap-2">
                <span className="narrow">{cityOf(location)}</span>
                <span className="text-sm text-muted">
                  <strong className="text-ink">{count}</strong> of {here.length}
                </span>
              </span>
              <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-raised">
                <span
                  className="block h-full rounded-full bg-cheaper"
                  style={{
                    width: `${(count / (here.length || 1)) * PERCENT}%`,
                  }}
                />
              </span>
            </li>
          );
        })}
      </ul>

      <div className="mt-12 flex flex-wrap items-center gap-2">
        {CHOICES.map(([name, choices]) => (
          <div
            className="flex gap-1.5 pe-3"
            key={name}
          >
            {choices.map(([value, label]) => {
              const isActive = params.get(name) === value;

              return (
                <button
                  aria-pressed={isActive}
                  className="chip text-sm"
                  key={value}
                  onClick={() => {
                    setParam(name, isActive ? '' : value);
                  }}
                  type="button"
                >
                  {label}
                </button>
              );
            })}
          </div>
        ))}
        <label className="flex items-center gap-2 lg:ms-auto">
          <span className="text-sm text-muted">Sort</span>
          <select
            className="field"
            onChange={(event) => {
              setParam('sort', event.target.value);
            }}
            value={sortKey}
          >
            {Object.entries(SORTS).map(([value, [text]]) => (
              <option
                key={value}
                value={value}
              >
                {text}
              </option>
            ))}
          </select>
        </label>
      </div>

      {shown.length === 0 && (
        <p className="panel mt-6">
          No cloud type matches all of these. Switch one of them off.
        </p>
      )}

      {groups.map(({ id, rows, text, title }) =>
        rows.length === 0 ? null : (
          <section
            className="mt-10"
            key={id}
          >
            <h2 className="text-2xl">{title}</h2>
            <p className="mb-3 mt-1 text-muted">{text}</p>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Type</th>
                    {LOCATION_ORDER.map((location) => (
                      <th
                        key={location}
                        scope="col"
                      >
                        {cityOf(location)}
                      </th>
                    ))}
                    <th
                      className="number"
                      scope="col"
                    >
                      Per vCPU
                    </th>
                    <th
                      className="number"
                      scope="col"
                    >
                      Per GB memory
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((product) => {
                    const { id: productId, name, specs } = product;
                    const lowest = lowestPrice(product);
                    const isDearerElsewhere = product.offers
                      .filter(isInStock)
                      .some(({ priceMonthly }) => (priceMonthly ?? 0) > lowest);

                    return (
                      <tr key={productId}>
                        <th
                          className="whitespace-nowrap"
                          scope="row"
                        >
                          <Link
                            className="font-semibold hover:underline"
                            to={`/${productId.replace(':', '/')}`}
                          >
                            {name}
                          </Link>
                          <span className="narrow block text-sm text-muted">
                            {specs.cores} vCPU
                            {specs.arch === 'arm' ? ' Arm' : ''}, {specs.ramGb}{' '}
                            GB, {formatGb(specs.diskGb ?? 0)}
                          </span>
                        </th>
                        {LOCATION_ORDER.map((location) => {
                          const offer = product.offers.find(
                            (item) => item.location === location,
                          );

                          return (
                            <OfferCell
                              isLowest={
                                isDearerElsewhere &&
                                offer?.priceMonthly === lowest
                              }
                              key={location}
                              now={now}
                              offer={offer}
                              since={stockSince[`${productId}|${location}`]}
                            />
                          );
                        })}
                        <td className="number narrow">
                          <Price
                            ipv4={IPV4 / (product.specs.cores ?? 1)}
                            net={perUnit(product, 'cores')}
                          />
                        </td>
                        <td className="number narrow">
                          <Price
                            ipv4={IPV4 / (product.specs.ramGb ?? 1)}
                            net={perUnit(product, 'ramGb')}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        ),
      )}
      <p className="mt-8 max-w-[65ch] text-muted">
        Stock comes from Hetzner&apos;s own API, which calls it an indicator and
        not a guarantee. New accounts can also have lower limits.
      </p>
    </>
  );
};

export default Cloud;
