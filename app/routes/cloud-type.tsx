import { useLocation } from 'react-router';

import { Alternatives } from '@/components/alternatives.tsx';
import { ChangeList } from '@/components/change-list.tsx';
import { Facts, PageHeader, Section } from '@/components/page.tsx';
import { PriceHistory } from '@/components/price-history.tsx';
import { Price } from '@/components/price.tsx';
import { PushAlert, PushAlertList } from '@/components/push-alert.tsx';
import { StockStrip } from '@/components/stock-strip.tsx';
import { cityOf } from '@/data/locations.ts';
import { collapseFlips } from '@/lib/describe-change.ts';
import { formatDate, formatGb } from '@/lib/format.ts';
import { alternativesTo } from '@/lib/market.ts';
import { pageMeta } from '@/lib/page-meta.ts';
import { stockQuery } from '@/lib/stock-alert.ts';
import { loadChanges, PRICE_FIELDS, STOCK_FIELDS } from '~/queries/changes.ts';
import { loadGaps, loadProductHistory } from '~/queries/products.ts';
import { loadRentalOptions } from '~/queries/rental-options.ts';
import { currentTime, databaseOf, DAY } from '~/queries/shared.ts';

import type { Route } from './+types/cloud-type';

const STOCK_DAYS = 30;
const SHOWN_CHANGES = 15;
const READ_PER_SHOWN = 6;

export const meta: Route.MetaFunction = ({ loaderData }) => {
  const name =
    (loaderData as typeof loaderData | undefined)?.product.name ??
    'Cloud server';

  return pageMeta(
    `Hetzner ${name} price history and availability`,
    `What the Hetzner Cloud ${name} costs in each location, how its price changed, and how often it is in stock.`,
  );
};

export const loader = async ({ context, params }: Route.LoaderArgs) => {
  const database = databaseOf(context);
  const id = `cloud:${params.name}`;
  const [data, changes, gaps, options] = await Promise.all([
    loadProductHistory(database, id, ['priceMonthly', 'available']),
    loadChanges(database, {
      fields: [...PRICE_FIELDS, ...STOCK_FIELDS],
      limit: SHOWN_CHANGES * READ_PER_SHOWN,
      productId: id,
    }),
    loadGaps(database, 'cloud'),
    loadRentalOptions(database, currentTime()),
  ]);

  if (data === null) {
    throw new Response(null, { status: 404 });
  }

  return {
    ...data,
    alternatives: alternativesTo(
      options,
      `/cloud/${params.name}`,
      data.product.specs,
    ),
    changes: collapseFlips(changes).slice(0, SHOWN_CHANGES),
    gaps,
    now: currentTime(),
  };
};

const HOURS_PER_MONTH = 730;

const CloudType = ({ loaderData }: Route.ComponentProps) => {
  const { alternatives, changes, gaps, history, now, offers, product } =
    loaderData;
  const { specs } = product;
  const { hash } = useLocation();
  const listed = offers.filter((offer) => offer.listed === 1);
  const inStock = listed.filter(({ available }) => available === 1);
  const cheapest = inStock.toSorted(
    (a, b) => (a.priceMonthly ?? 0) - (b.priceMonthly ?? 0),
  )[0];
  const from = Math.max(now - STOCK_DAYS * DAY, product.firstSeen);

  return (
    <>
      <PageHeader title={product.name}>
        {cheapest ? (
          <>
            In stock in {inStock.length} of {listed.length} locations. Cheapest
            in {cityOf(cheapest.location)} at{' '}
            <strong className="text-ink">
              <Price
                ipv4={0.5}
                net={cheapest.priceMonthly ?? 0}
              />
            </strong>{' '}
            per month.
          </>
        ) : (
          'Sold out in every location right now.'
        )}
      </PageHeader>
      <Facts
        items={[
          ['CPU', `${specs.cores} ${specs.cpuType} vCPU, ${specs.arch}`],
          ['RAM', `${specs.ramGb} GB`],
          ['Disk', formatGb(specs.diskGb ?? 0)],
          ['Recorded since', formatDate(product.firstSeen)],
        ]}
      />

      <Section title="Locations">
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Location</th>
                <th scope="col">Stock</th>
                <th scope="col">Per month</th>
                <th scope="col">Per hour</th>
                <th scope="col">Hourly price reaches the monthly cap after</th>
                <th scope="col">Included traffic</th>
                <th scope="col">Extra traffic</th>
              </tr>
            </thead>
            <tbody>
              {listed.map((offer) => (
                <tr
                  aria-current={
                    hash === `#${offer.location}` ? 'location' : undefined
                  }
                  id={offer.location}
                  key={offer.location}
                >
                  <th scope="row">
                    <span className="text-base text-ink">
                      {cityOf(offer.location)}
                    </span>
                  </th>
                  <td
                    className={
                      offer.available === 1 ? 'text-cheaper' : 'text-dearer'
                    }
                  >
                    {offer.available === 1 ? 'In stock' : 'Sold out'}
                    {offer.available !== 1 && (
                      <PushAlert
                        className="mt-1 text-sm"
                        isQuiet
                        labels={['Alert me when it is back', 'Stop the alert']}
                        query={stockQuery({
                          location: offer.location,
                          productId: product.id,
                        })}
                      />
                    )}
                  </td>
                  <td className="font-semibold">
                    <Price
                      ipv4={0.5}
                      net={offer.priceMonthly ?? 0}
                    />
                  </td>
                  <td>
                    <Price
                      isExact
                      net={offer.priceHourly ?? 0}
                    />
                  </td>
                  <td>
                    {offer.priceHourly === null
                      ? ''
                      : `${Math.min(HOURS_PER_MONTH, Math.round((offer.priceMonthly ?? 0) / offer.priceHourly))} hours`}
                  </td>
                  <td>
                    {offer.trafficTb === null ? '' : `${offer.trafficTb} TB`}
                  </td>
                  <td>
                    {offer.trafficPrice === null ? (
                      ''
                    ) : (
                      <>
                        <Price net={offer.trafficPrice} /> per TB
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <PushAlertList />
      </Section>

      <Alternatives {...alternatives} />

      <Section title="Price history">
        <PriceHistory
          now={now}
          series={history['priceMonthly'] ?? []}
          title={`Monthly price of ${product.name} per location`}
        />
      </Section>

      <Section
        aside={<span className="text-muted">Share of time in stock</span>}
        title={`Stock, up to ${STOCK_DAYS} days`}
      >
        <div className="panel">
          {(history['available'] ?? []).map(({ location, points }) => (
            <StockStrip
              from={from}
              gaps={gaps}
              key={location}
              label={cityOf(location)}
              points={points}
              to={now}
            />
          ))}
          <p className="mt-3 text-sm text-muted">
            {formatDate(from)} to now. Green is in stock, grey is sold out,
            hatched was not recorded.
          </p>
        </div>
      </Section>

      {changes.length > 0 && (
        <Section
          aside={
            <a
              className="text-link"
              href={`/feed.xml?product=${product.id}&stock=1`}
            >
              Feed for {product.name}
            </a>
          }
          title="Recent changes"
        >
          <ChangeList
            changes={changes}
            hasName={false}
          />
        </Section>
      )}
    </>
  );
};

export default CloudType;
