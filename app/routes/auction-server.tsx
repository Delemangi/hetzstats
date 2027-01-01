import type { ReactNode } from 'react';

import { Link } from 'react-router';

import type { JudgedServer } from '~/queries/auction.ts';

import { AuctionTable } from '@/components/auction-table.tsx';
import { Facts, PageHeader, Section } from '@/components/page.tsx';
import { PriceRange } from '@/components/price-range.tsx';
import { Price, PriceFigure, VerdictLabel } from '@/components/price.tsx';
import { StepChart } from '@/components/step-chart.tsx';
import { cpuSpec } from '@/data/cpus.ts';
import { cityOf } from '@/data/locations.ts';
import { drivesOf } from '@/lib/drives.ts';
import {
  formatDate,
  formatDateTime,
  formatDuration,
  formatPercent,
  formatPrice,
} from '@/lib/format.ts';
import { pageMeta } from '@/lib/page-meta.ts';
import { usePrice } from '@/lib/settings.ts';
import { isBargain } from '@/lib/timing.ts';
import { loadAuctionServer } from '~/queries/auction.ts';
import { currentTime, databaseOf, DAY } from '~/queries/shared.ts';

import type { Route } from './+types/auction-server';

export const meta: Route.MetaFunction = ({ loaderData }) => {
  const server = (loaderData as typeof loaderData | undefined)?.server;

  return server === undefined
    ? []
    : pageMeta(
        `${server.cpu}, ${server.ramGb} GB RAM: Hetzner auction server ${server.id}`,
        `Price history of Hetzner auction server ${server.id} and whether it is a good price.`,
      );
};

export const loader = async ({ context, params }: Route.LoaderArgs) => {
  const now = currentTime();
  const id = Number(params.id);
  const data = Number.isSafeInteger(id)
    ? await loadAuctionServer(databaseOf(context), id, now)
    : null;

  if (data === null) {
    throw new Response(null, { status: 404 });
  }

  return { ...data, now };
};

const PERCENT = 100;

const Judgement = ({ server }: { server: JudgedServer }) => {
  const { guidance } = server;
  const isGone = server.leftAt !== null;

  return guidance === null ? (
    <>
      <h2 className="text-xl">Too few similar servers to compare</h2>
      <p className="mt-2 text-muted">
        A price is only judged against at least six similar servers seen in the
        last 30 days.
      </p>
    </>
  ) : (
    <>
      <h2 className="text-xl">
        {server.isBargain && 'Against similar servers: '}
        <VerdictLabel verdict={guidance.verdict} />
      </h2>
      <p className="mt-1 max-w-prose">
        {guidance.days === null ? (
          <>
            Compared with {guidance.summary.count} servers with {guidance.basis}
            ,{' '}
            {guidance.isFromExits
              ? 'using the last price before each left the auction.'
              : 'using asking prices, because few have left the auction since recording began.'}
          </>
        ) : (
          `Compared with the lowest price of this exact configuration on each of the ${guidance.days} days it was on offer in the last 30.`
        )}
      </p>
      <PriceRange
        ipv4={server.ipv4Price}
        price={server.price}
        summary={guidance.summary}
      />
      {server.twin !== null && (
        <p className="mt-4 max-w-prose">
          <Link
            className="text-link"
            to={`/auction/${server.twin.id}`}
          >
            An identical server
          </Link>{' '}
          is on offer for{' '}
          <Price
            ipv4={server.ipv4Price}
            net={server.twin.price}
          />
          .
        </p>
      )}
      {guidance.exits !== null && !isGone && (
        <p className="mt-4 max-w-prose">
          Wait or buy? Half of the servers like this were gone
          {guidance.exits.medianHours === null
            ? ''
            : ` within ${formatDuration(guidance.exits.medianHours * 3_600)}`}
          {guidance.exits.medianDrops < 1
            ? ' before their price dropped at all.'
            : ` after ${Math.round(guidance.exits.medianDrops)} price drops, ${formatPercent(guidance.exits.medianDiscount * PERCENT, 1)} below their first price.`}
        </p>
      )}
    </>
  );
};

const ConfigHistory = ({
  ipv4,
  lows,
  now,
}: {
  ipv4: number;
  lows: Array<{ day: number; lowest: number }>;
  now: number;
}) => {
  const toShown = usePrice();

  return lows.length < 2 ? null : (
    <Section
      intro="The lowest price of the day for a server with this CPU, memory and drives."
      title="What this configuration has cost"
    >
      <div className="panel">
        <StepChart
          format={formatPrice}
          from={lows[0]?.day ?? now}
          isStepped={false}
          series={[
            {
              color: 1,
              label: 'Lowest price of the day',
              points: lows.map(({ day, lowest }) => ({
                at: day,
                value: toShown(lowest, ipv4),
              })),
            },
          ]}
          title="Lowest price of this configuration per day"
          to={now}
        />
      </div>
    </Section>
  );
};

const CheapestNote = ({ server }: { server: JudgedServer }) =>
  server.isBargain ||
  server.leftAt !== null ||
  !isBargain(server.price, server.nextPrice) ? null : (
    <p className="mb-5 max-w-prose border-b border-line pb-5">
      Still cheaper than anything comparable on offer: the next one costs{' '}
      <Price
        ipv4={server.ipv4Price}
        net={server.nextPrice ?? 0}
      />
      . It is no bargain, though: this is not below what servers like this one
      usually cost.
    </p>
  );

const BargainNote = ({ server }: { server: JudgedServer }) =>
  !server.isBargain || server.nextPrice === null ? null : (
    <p className="mb-5 max-w-prose border-b border-line pb-5">
      <span className="font-semibold text-cheaper">
        {server.leftAt === null ? 'This is a bargain.' : 'This was a bargain.'}
      </span>{' '}
      The cheapest comparable auction server{' '}
      {server.leftAt === null ? 'costs' : 'cost'}{' '}
      <Price
        ipv4={server.ipv4Price}
        net={server.nextPrice}
      />
      .{' '}
      <Link
        className="text-link"
        to="/auction/timing"
      >
        How long bargains last
      </Link>
    </p>
  );

const AuctionServer = ({ loaderData }: Route.ComponentProps) => {
  const { lows, now, prices, server, similar } = loaderData;
  const toShown = usePrice();
  const isGone = server.leftAt !== null;
  const end = server.leftAt ?? now;
  const cpu = cpuSpec(server.cpuSlug, server.cpuCount);

  return (
    <>
      <PageHeader
        title={
          <>
            <span className="inline-block">{server.cpu},</span>{' '}
            <span className="inline-block">{server.ramGb} GB RAM</span>
          </>
        }
      >
        {isGone
          ? `Left the auction ${formatDateTime(end)}, after ${formatDuration(end - server.firstSeen)} on record.`
          : `Auction server ${server.id} in ${cityOf(server.location)}.`}
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-[18rem_1fr]">
        <div className="panel">
          <p className="text-muted">
            {isGone ? 'Last price per month' : 'Price per month'}
          </p>
          <p className="mt-3 text-6xl">
            <PriceFigure
              ipv4={server.ipv4Price}
              net={server.price}
            />
          </p>
          <p className="mt-4 text-sm text-muted">
            {server.setup > 0
              ? `Plus ${formatPrice(server.setup)} setup`
              : 'No setup fee'}
            {!isGone &&
              server.nextDropAt !== null &&
              (server.nextDropAt > now
                ? `. Next drop in ${formatDuration(server.nextDropAt - now)}`
                : '. Price drop due now')}
          </p>
          {!isGone && (
            <p className="mt-4">
              <a
                className="button button-main"
                // Hetzner's own auction page, searched for this server.
                href={`https://www.hetzner.com/sb/#search=${server.id}`}
                rel="noopener"
              >
                Order on hetzner.com
              </a>
              <span className="mt-2 block text-sm text-muted">
                Opens this server, number {server.id}, in Hetzner&apos;s
                auction.
              </span>
            </p>
          )}
        </div>

        <div className="panel">
          <BargainNote server={server} />
          <CheapestNote server={server} />
          <Judgement server={server} />
        </div>
      </div>

      <ConfigHistory
        ipv4={server.ipv4Price}
        lows={lows}
        now={now}
      />

      <Section title="This server's price">
        <div className="panel">
          {prices.length < 2 && end - server.firstSeen < DAY ? (
            <p className="text-muted">
              {`The price has not changed since this server was first recorded on ${formatDateTime(server.firstSeen)}.`}
            </p>
          ) : (
            <StepChart
              format={formatPrice}
              from={server.firstSeen}
              series={[
                {
                  color: 1,
                  label: 'per month',
                  points: prices.map(({ at, value }) => ({
                    at,
                    value: toShown(value, server.ipv4Price),
                  })),
                },
              ]}
              title={`Price of auction server ${server.id}`}
              to={end}
            />
          )}
        </div>
      </Section>

      <Section title="Hardware">
        <Facts
          items={[
            [
              'CPU',
              <Link
                className="text-link"
                key="cpu"
                to={`/cpus/${server.cpuSlug}`}
              >
                {server.cpu}
              </Link>,
            ],
            [
              'Cores and threads',
              cpu === null ? 'Not known' : `${cpu.cores} / ${cpu.threads}`,
            ],
            ...(cpu === null || cpu.score === null
              ? []
              : [
                  [
                    'Geekbench 6 multi-core',
                    <Link
                      className="text-link"
                      key="score"
                      to="/cpus"
                    >
                      {cpu.score.toLocaleString('en-GB')} points
                    </Link>,
                  ] as [string, ReactNode],
                ]),
            ['RAM', `${server.ramGb} GB${server.ecc === 1 ? ' ECC' : ''}`],
            ['Storage', drivesOf(server)],
            ...(server.gpu === null
              ? []
              : [['GPU', server.gpu] as [string, string]]),
            ['Datacenter', server.datacenter],
            ['Network', `${server.bandwidth / 1_000} Gbit/s`],
            ['Price in dollars', `$${server.priceUsd.toFixed(2)} without VAT`],
            [
              'First recorded',
              // Older records only know the day.
              server.firstSeen % DAY === 0
                ? formatDate(server.firstSeen)
                : formatDateTime(server.firstSeen),
            ],
            [
              'First recorded price',
              <Price
                ipv4={server.ipv4Price}
                key="first"
                net={server.firstPrice}
              />,
            ],
          ]}
        />
      </Section>

      {similar.length > 0 && (
        <Section title="Similar servers on offer">
          <AuctionTable
            now={now}
            servers={similar}
          />
        </Section>
      )}
    </>
  );
};

export default AuctionServer;
