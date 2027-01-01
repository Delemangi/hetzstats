import { Link } from 'react-router';

import { AuctionTable } from '@/components/auction-table.tsx';
import { HistoryPanel } from '@/components/history-panel.tsx';
import { PageHeader, Section } from '@/components/page.tsx';
import { PriceGuideTable } from '@/components/price-guide-table.tsx';
import { Price } from '@/components/price.tsx';
import { cpuSpec } from '@/data/cpus.ts';
import { formatPrice } from '@/lib/format.ts';
import { pageMeta } from '@/lib/page-meta.ts';
import { usePrice } from '@/lib/settings.ts';
import { summarize } from '@/lib/statistics.ts';
import { loadAuction, loadStats } from '~/queries/auction.ts';
import { buildPriceGuide } from '~/queries/price-guide.ts';
import {
  currentTime,
  databaseOf,
  GUIDE_DAYS,
  loadMarket,
  MARKET_DAYS,
} from '~/queries/shared.ts';

import type { Route } from './+types/cpu';

const SHOWN_OTHERS = 8;

export const meta: Route.MetaFunction = ({ loaderData }) => {
  const name =
    (loaderData as typeof loaderData | undefined)?.name ?? 'Auction CPU';

  return pageMeta(
    `${name}: Hetzner auction prices`,
    `What Hetzner auction servers with an ${name} cost, what a good price is, and which are on offer now.`,
  );
};

export const loader = async ({ context, params }: Route.LoaderArgs) => {
  const database = databaseOf(context);
  const now = currentTime();
  const [market, auction, stats] = await Promise.all([
    loadMarket(database, now),
    loadAuction(database, now),
    loadStats(database, now, MARKET_DAYS, 'cpu', params.slug),
  ]);
  const seen = market.filter(({ cpuSlug }) => cpuSlug === params.slug);
  const [first] = seen;

  if (first === undefined) {
    throw new Response(null, { status: 404 });
  }

  const cores = cpuSpec(params.slug, 1)?.cores;
  const others = Map.groupBy(
    auction.filter(
      ({ cpuSlug }) =>
        cpuSlug !== params.slug &&
        cores !== undefined &&
        cpuSpec(cpuSlug, 1)?.cores === cores,
    ),
    ({ cpuSlug }) => cpuSlug,
  );

  return {
    guide: buildPriceGuide(seen),
    name: first.cpu,
    now,
    onOffer: auction.filter(({ cpuSlug }) => cpuSlug === params.slug),
    others: [...others]
      .map(([slug, group]) => ({
        count: group.length,
        lowest: Math.min(...group.map(({ price }) => price)),
        name: group[0]?.cpu ?? slug,
        slug,
      }))
      .toSorted((a, b) => a.lowest - b.lowest)
      .slice(0, SHOWN_OTHERS),
    slug: params.slug,
    stats,
    summary: summarize(seen.map(({ price }) => price)),
  };
};

const scoreText = (score: null | number) =>
  score === null
    ? ''
    : ` Geekbench 6 multi-core: ${score.toLocaleString('en-GB')} points.`;

// What Hetzner charges for the IPv4 address of an auction server.
const IPV4 = 1.7;

const Cpu = ({ loaderData }: Route.ComponentProps) => {
  const { guide, name, now, onOffer, others, slug, stats, summary } =
    loaderData;
  const spec = cpuSpec(slug, 1);
  const toShown = usePrice();
  const [cheapest] = onOffer;

  return (
    <>
      <PageHeader
        figures={[
          { label: 'On offer', note: 'servers now', value: onOffer.length },
          ...(cheapest === undefined
            ? []
            : [
                {
                  label: 'Cheapest now',
                  note: `${cheapest.ramGb} GB memory`,
                  tone: 'good' as const,
                  value: (
                    <Price
                      ipv4={cheapest.ipv4Price}
                      net={cheapest.price}
                    />
                  ),
                },
              ]),
          {
            label: 'Median price',
            note: `${summary.count} seen in ${GUIDE_DAYS} days`,
            value: (
              <Price
                ipv4={IPV4}
                net={summary.median}
              />
            ),
          },
          {
            label: 'Lowest seen',
            note: 'per month',
            value: (
              <Price
                ipv4={IPV4}
                net={summary.min}
              />
            ),
          },
          ...(spec === null
            ? []
            : [
                {
                  label: 'Median per core',
                  note: 'per month',
                  value: (
                    <Price
                      ipv4={IPV4 / spec.cores}
                      net={summary.median / spec.cores}
                    />
                  ),
                },
              ]),
        ]}
        title={name}
      >
        {spec === null
          ? 'A CPU in the Hetzner server auction.'
          : `${spec.cores} cores and ${spec.threads} threads, released in ${spec.year}.${scoreText(spec.score)}`}
      </PageHeader>

      {guide.length > 0 && (
        <Section title="What to pay">
          <PriceGuideTable rows={guide} />
        </Section>
      )}

      <Section title="On offer now">
        {onOffer.length > 0 ? (
          <AuctionTable
            now={now}
            servers={onOffer}
          />
        ) : (
          <p className="panel">
            None right now.{' '}
            <a
              className="text-link"
              href={`/feed.xml?type=auction&cpu=${encodeURIComponent(name)}`}
            >
              Subscribe to the feed
            </a>{' '}
            to hear when one appears.
          </p>
        )}
      </Section>

      <div className="mt-16 grid gap-5 lg:grid-cols-2">
        <HistoryPanel
          format={formatPrice}
          from={stats[0]?.hour ?? now}
          isStepped={false}
          series={[
            {
              color: 1,
              label: 'Median',
              points: stats.map(({ hour, median }) => ({
                at: hour,
                value: toShown(median),
              })),
            },
            {
              color: 3,
              label: 'Lowest',
              points: stats.map(({ hour, min }) => ({
                at: hour,
                value: toShown(min),
              })),
            },
          ]}
          title="Price over time"
          to={now}
        />
        <HistoryPanel
          format={(value) => String(Math.round(value))}
          from={stats[0]?.hour ?? now}
          isStepped={false}
          series={[
            {
              color: 1,
              label: 'servers',
              points: stats.map(({ count, hour }) => ({
                at: hour,
                value: count,
              })),
            },
          ]}
          title="Servers on offer over time"
          to={now}
        />
      </div>

      {others.length > 0 && spec !== null && (
        <Section title={`Other ${spec.cores}-core CPUs on offer`}>
          <ul className="flex flex-wrap gap-2">
            {others.map((other) => (
              <li key={other.slug}>
                <Link
                  className="chip"
                  to={`/cpus/${other.slug}`}
                >
                  {other.name}
                  <span className="text-muted">
                    from <Price net={other.lowest} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
};

export default Cpu;
