import { Alternatives } from '@/components/alternatives.tsx';
import { ChangeList } from '@/components/change-list.tsx';
import { Facts, PageHeader, Section } from '@/components/page.tsx';
import { PriceHistory } from '@/components/price-history.tsx';
import { Price } from '@/components/price.tsx';
import { cityOf } from '@/data/locations.ts';
import { totalCost } from '@/lib/cost.ts';
import { formatDate } from '@/lib/format.ts';
import { alternativesTo } from '@/lib/market.ts';
import { pageMeta } from '@/lib/page-meta.ts';
import { loadChanges, PRICE_FIELDS, STOCK_FIELDS } from '~/queries/changes.ts';
import { loadProductHistory } from '~/queries/products.ts';
import { loadRentalOptions } from '~/queries/rental-options.ts';
import { currentTime, databaseOf } from '~/queries/shared.ts';

import type { Route } from './+types/dedicated-model';

export const meta: Route.MetaFunction = ({ loaderData }) => {
  const name =
    (loaderData as typeof loaderData | undefined)?.product.name ??
    'Dedicated server';

  return pageMeta(
    `Hetzner ${name} price and setup fee history`,
    `What the Hetzner ${name} costs per month, its setup fee, how both changed, and the total cost over time.`,
  );
};

export const loader = async ({ context, params }: Route.LoaderArgs) => {
  const database = databaseOf(context);
  const id = `dedicated:${params.name}`;
  const [data, changes, options] = await Promise.all([
    loadProductHistory(database, id, ['priceMonthly', 'setup']),
    loadChanges(database, {
      fields: [...PRICE_FIELDS, ...STOCK_FIELDS],
      limit: 15,
      productId: id,
    }),
    loadRentalOptions(database, currentTime()),
  ]);

  if (data === null) {
    throw new Response(null, { status: 404 });
  }

  return {
    ...data,
    // The auction does not say enough about GPUs to compare them.
    alternatives: data.product.specs.gpu
      ? null
      : alternativesTo(
          options,
          `/dedicated/${params.name}`,
          data.product.specs,
        ),
    changes,
    now: currentTime(),
  };
};

const TERMS = [1, 3, 6, 12, 24, 36];
const IPV4 = 1.7;

const DedicatedModel = ({ loaderData }: Route.ComponentProps) => {
  const { alternatives, changes, history, now, offers, product } = loaderData;
  const { specs } = product;
  const listed = offers.filter((item) => item.listed === 1);
  const [offer] = listed;
  const monthly = offer?.priceMonthly ?? 0;
  const setup = offer?.setup ?? 0;

  return (
    <>
      <PageHeader title={product.name}>
        {offer === undefined ? (
          'Hetzner no longer sells this model.'
        ) : (
          <>
            <strong className="text-ink">
              <Price
                ipv4={IPV4}
                net={monthly}
              />
            </strong>{' '}
            per month plus a one-time setup fee of{' '}
            <strong className="text-ink">
              <Price net={setup} />
            </strong>
            {offer.priceMonthlyUsd === null
              ? '.'
              : `. In dollars: $${offer.priceMonthlyUsd.toFixed(2)} per month, without VAT or an IPv4 address.`}
          </>
        )}
      </PageHeader>
      <Facts
        items={[
          ['CPU', specs.cpu],
          ['Cores and threads', `${specs.cores} / ${specs.threads}`],
          ['RAM', `${specs.ramGb} GB`],
          ['Storage', specs.storage],
          ...(specs.gpu ? [['GPU', specs.gpu] as [string, string]] : []),
          ['Locations', listed.map((item) => cityOf(item.location)).join(', ')],
          ['Recorded since', formatDate(product.firstSeen)],
          [
            'Order',
            <a
              className="text-link"
              href={specs.url}
              key="url"
            >
              hetzner.com
            </a>,
          ],
        ]}
      />

      <Section title="What it costs in total">
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Rented for</th>
                <th scope="col">Total</th>
                <th scope="col">Average per month</th>
              </tr>
            </thead>
            <tbody>
              {TERMS.map((months) => (
                <tr key={months}>
                  <td>{months === 1 ? '1 month' : `${months} months`}</td>
                  <td className="font-semibold">
                    <Price
                      ipv4={IPV4 * months}
                      net={totalCost(
                        { ipv4: IPV4, monthly, setup },
                        months,
                        false,
                      )}
                    />
                  </td>
                  <td>
                    <Price
                      ipv4={IPV4}
                      net={monthly + setup / months}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      {alternatives !== null && <Alternatives {...alternatives} />}

      <Section title="Monthly price history">
        <PriceHistory
          now={now}
          series={history['priceMonthly'] ?? []}
          title={`Monthly price of ${product.name}`}
        />
      </Section>
      <Section title="Setup fee history">
        <PriceHistory
          now={now}
          series={history['setup'] ?? []}
          title={`Setup fee of ${product.name}`}
        />
      </Section>

      {(specs.configurations?.length ?? 0) > 1 && (
        <Section title="Configurations sold under this name">
          <ul className="list-disc ps-5">
            {specs.configurations?.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
          <p className="mt-2 text-muted">
            The recorded price of{' '}
            <Price
              ipv4={IPV4}
              net={monthly}
            />{' '}
            is for the first one. Others can cost more.
          </p>
        </Section>
      )}

      {changes.length > 0 && (
        <Section title="Recent changes">
          <ChangeList
            changes={changes}
            hasName={false}
          />
        </Section>
      )}
    </>
  );
};

export default DedicatedModel;
