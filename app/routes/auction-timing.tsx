import type { ReactNode } from 'react';
import type { ShouldRevalidateFunctionArgs } from 'react-router';

import { Link } from 'react-router';

import type { Bargain, Level, LevelSpeed, Slot, Timing } from '@/lib/timing.ts';

import { BargainAlert } from '@/components/bargain-alert.tsx';
import { BargainList } from '@/components/bargain-list.tsx';
import { Columns } from '@/components/bars.tsx';
import { PageHeader, Section } from '@/components/page.tsx';
import { Price } from '@/components/price.tsx';
import { PushAlert, PushAlertList } from '@/components/push-alert.tsx';
import {
  formatDateTime,
  formatDuration,
  formatPercent,
  formatPrice,
} from '@/lib/format.ts';
import { onlyOnRefresh } from '@/lib/only-on-refresh.ts';
import { pageMeta } from '@/lib/page-meta.ts';
import { usePrice } from '@/lib/settings.ts';
import {
  analyzeTiming,
  BARGAINS_FOR_HOURS,
  bestHours,
  DAYS_FOR_HOURS,
  HORIZONS,
  newestBargains,
  WEEKDAYS,
} from '@/lib/timing.ts';
import { useAutoRefresh } from '@/lib/use-auto-refresh.ts';
import { loadAuction } from '~/queries/auction.ts';
import {
  currentTime,
  databaseOf,
  DAY,
  loadMarket,
  loadPreciseStart,
  MARKET_DAYS,
} from '~/queries/shared.ts';

import type { Route } from './+types/auction-timing';

const PERCENT = 100;
const SHOWN = 20;
const LABEL_EVERY = 6;

export const meta: Route.MetaFunction = () =>
  pageMeta(
    'When to buy a Hetzner auction server',
    'When bargains appear in the Hetzner server auction, how quickly they are gone, and whether waiting for a price drop pays off.',
  );

export const shouldRevalidate = (change: ShouldRevalidateFunctionArgs) =>
  onlyOnRefresh(change);

export const loader = async ({ context }: Route.LoaderArgs) => {
  const database = databaseOf(context);
  const now = currentTime();
  const [auction, market, start] = await Promise.all([
    loadAuction(database, now),
    loadMarket(database, now),
    loadPreciseStart(database, now),
  ]);
  const since = Math.max(start, now - MARKET_DAYS * DAY);
  const { bargains, ...timing } = analyzeTiming(market, since, now);

  return {
    count: bargains.length,
    latest: bargains.slice(0, SHOWN),
    now,
    onOffer: newestBargains(auction),
    since,
    timing,
  };
};

const hourText = (hour: number) => `${String(hour).padStart(2, '0')}:00`;

const LEVELS: Record<Level, [name: string, meaning: string]> = {
  above: ['Expensive', 'over 15% more than the next comparable'],
  bargain: ['Bargain', 'at least 15% less than the next comparable'],
  usual: ['Usual price', 'anything between'],
};

const SpeedTable = ({ speeds }: { speeds: LevelSpeed[] }) => (
  <div className="table-scroll">
    <table>
      <thead>
        <tr>
          <th scope="col">First price</th>
          <th
            className="number"
            scope="col"
          >
            Seen
          </th>
          {HORIZONS.map(([label]) => (
            <th
              className="number"
              key={label}
              scope="col"
            >
              Gone in {label}
            </th>
          ))}
          <th
            className="number"
            scope="col"
          >
            Half gone after
          </th>
        </tr>
      </thead>
      <tbody>
        {speeds.map(({ count, gone, halfLife, level }) => (
          <tr key={level}>
            <th scope="row">
              <span className={level === 'bargain' ? 'text-cheaper' : ''}>
                {LEVELS[level][0]}
              </span>
              <span className="block min-w-40 text-sm font-normal text-muted">
                {LEVELS[level][1]}
              </span>
            </th>
            <td className="number">{count}</td>
            {gone.map((share, index) => (
              <td
                className="number"
                key={HORIZONS[index]?.[0]}
              >
                {share === null ? (
                  <span className="text-sm text-muted">too early</span>
                ) : (
                  formatPercent(share * PERCENT)
                )}
              </td>
            ))}
            <td className="number">
              {halfLife === null ? (
                <span className="text-sm text-muted">too early</span>
              ) : (
                formatDuration(halfLife)
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const perHour = ({ bargains, hours }: Slot) =>
  hours === 0 ? 0 : bargains / hours;

const slotText = (name: string, slot: Slot) =>
  slot.hours === 0
    ? `${name}: not recorded yet`
    : `${name}: ${slot.bargains} in ${slot.hours.toFixed(1)} h recorded`;

const WeekGrid = ({ week }: { week: Slot[][] }) => {
  const highest = Math.max(...week.flat().map(perHour), Number.MIN_VALUE);

  return (
    <div className="table-scroll mt-8">
      <table className="text-sm">
        <caption className="mb-3 text-start text-muted">
          Bargains by weekday and hour. The greener, the more per hour.
        </caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            {week[0]?.map((_, hour) => (
              <th
                className="number"
                key={hourText(hour)}
                scope="col"
              >
                {hour}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {week.map((day, index) => (
            <tr key={WEEKDAYS[index]}>
              <th scope="row">{WEEKDAYS[index]}</th>
              {day.map((slot, hour) => (
                <td
                  className="number"
                  key={hourText(hour)}
                  style={{
                    background: `color-mix(in srgb, var(--cheaper) ${((perHour(slot) / highest) * 60).toFixed(0)}%, transparent)`,
                  }}
                  title={slotText(`${WEEKDAYS[index]} ${hourText(hour)}`, slot)}
                >
                  {slot.hours === 0 ? '' : slot.bargains}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

const LatestTable = ({ latest, now }: { latest: Bargain[]; now: number }) => (
  <div className="table-scroll">
    <table>
      <thead>
        <tr>
          <th scope="col">Server</th>
          <th scope="col">Listed</th>
          <th
            className="number"
            scope="col"
          >
            Price
          </th>
          <th
            className="number"
            scope="col"
          >
            Next comparable
          </th>
          <th
            className="number"
            scope="col"
          >
            On offer for
          </th>
        </tr>
      </thead>
      <tbody>
        {latest.map((server) => (
          <tr key={server.id}>
            <th scope="row">
              <Link
                className="whitespace-nowrap hover:underline"
                to={`/auction/${server.id}`}
              >
                {server.cpu}
              </Link>
              <span className="block text-sm font-normal text-muted">
                {server.ramGb} GB, {server.storage}
              </span>
            </th>
            <td className="whitespace-nowrap">
              {formatDateTime(server.firstSeen)}
            </td>
            <td className="number text-cheaper">
              <Price net={server.price} />
            </td>
            <td className="number">
              <Price net={server.next} />
            </td>
            <td className="number whitespace-nowrap">
              {server.leftAt === null ? (
                <span className="text-cheaper">
                  {formatDuration(now - server.firstSeen)}, still there
                </span>
              ) : (
                formatDuration(server.leftAt - server.firstSeen)
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const waitingText = (
  { drop, saving }: Omit<Timing, 'bargains'>,
  format: (net: number) => string,
) => {
  if (drop === null) {
    return 'Too few drops have been seen to say what waiting saves.';
  }

  const text = `A server gets about ${format(drop.perDay)} cheaper per day.`;

  return saving === null
    ? text
    : `${text} A bargain is typically ${formatPercent(saving * PERCENT)} cheaper than the next comparable server.`;
};

const AdviceItem = ({
  children,
  figure,
  title,
}: {
  children: ReactNode;
  // The number the advice rests on, when it is known.
  figure: null | string;
  title: string;
}) => (
  <div className="border-t border-line pt-4">
    <dt className="text-lg font-semibold">{title}</dt>
    <dd className="mt-1 text-muted">
      {figure !== null && (
        <span className="num mb-1 block text-3xl font-medium text-ink">
          {figure}
        </span>
      )}
      {children}
    </dd>
  </div>
);

const Advice = ({ timing }: { timing: Omit<Timing, 'bargains'> }) => {
  const toShown = usePrice();
  const halfLife = timing.speeds.find(
    ({ level }) => level === 'bargain',
  )?.halfLife;
  const best = bestHours(timing.hours);

  return (
    <dl className="grid gap-x-12 gap-y-8 lg:grid-cols-3">
      <AdviceItem
        figure={typeof halfLife === 'number' ? formatDuration(halfLife) : null}
        title={
          typeof halfLife === 'number'
            ? 'How long bargains last'
            : 'Bargain lifetime unknown'
        }
      >
        {typeof halfLife === 'number'
          ? 'Half of all bargains are gone within that time. Waiting for a lower price means losing it.'
          : 'Too few have been seen to say how long they last.'}
      </AdviceItem>
      <AdviceItem
        figure={
          timing.drop === null
            ? null
            : `${formatPrice(toShown(timing.drop.perDay))} a day`
        }
        title="What waiting saves"
      >
        {waitingText(timing, (net) => formatPrice(toShown(net)))}
      </AdviceItem>
      <AdviceItem
        figure={
          best === null
            ? null
            : `${hourText(best.from)} to ${hourText(best.to)}`
        }
        title={
          best === null
            ? 'The best hour is not known yet'
            : 'The best hours to look'
        }
      >
        {best === null
          ? `We need ${BARGAINS_FOR_HOURS} bargains and coverage across the day. So far: ${timing.hours.reduce((sum, slot) => sum + slot.bargains, 0)} bargains in ${formatDuration(timing.recorded)}.`
          : `${formatPercent(best.share * PERCENT)} of bargains appear in these three hours, German time.`}
      </AdviceItem>
    </dl>
  );
};

const AuctionTiming = ({ loaderData }: Route.ComponentProps) => {
  const { count, latest, now, onOffer, since, timing } = loaderData;
  const best = bestHours(timing.hours);
  const isBest = (hour: number) =>
    best !== null && (hour - best.from + 24) % 24 < 3;

  useAutoRefresh();

  return (
    <>
      <PageHeader title="When to buy from the auction">
        Most auction servers barely change in price. What pays off is catching a
        new listing that is far cheaper than anything comparable.
      </PageHeader>

      <Advice timing={timing} />

      <div className="grid gap-x-14 lg:grid-cols-[1fr_20rem]">
        <Section
          intro="At least 15% cheaper than every comparable server on offer for over an hour, and no dearer than servers like it usually are."
          title="Bargains right now"
        >
          <BargainList
            now={now}
            servers={onOffer}
          />
        </Section>
        <Section title="Be told in time">
          <PushAlert
            fallback={<BargainAlert servers={onOffer} />}
            labels={['Tell me about new bargains', 'Stop telling me']}
            query="bargain=1"
          />
          <PushAlertList />
          <p className="mt-6 text-sm text-muted">
            Or follow the{' '}
            <a
              className="text-link"
              href="/feed.xml?type=auction&bargain=1"
            >
              feed of bargains
            </a>{' '}
            in a reader that checks every few minutes.
          </p>
        </Section>
      </div>

      <Section
        intro="Share of new servers that had left the auction, by how their first price compared."
        title="How quickly servers go"
      >
        {timing.speeds.some(
          ({ gone, halfLife }) =>
            halfLife !== null || gone.some((share) => share !== null),
        ) ? (
          <SpeedTable speeds={timing.speeds} />
        ) : (
          <p className="text-muted">
            Too few new servers have been timed so far. The table appears once
            enough of them have been watched for a while.
          </p>
        )}
      </Section>

      <Section
        intro="New bargains per hour recorded, by hour of the day in German time."
        title="When bargains appear"
      >
        {timing.recorded >= DAY && (
          <Columns
            columns={timing.hours.map((slot, hour) => ({
              isMuted: slot.hours < 1,
              label: hour % LABEL_EVERY === 0 ? hourText(hour) : undefined,
              title: slotText(hourText(hour), slot),
              tone: isBest(hour) ? 'good' : undefined,
              value: perHour(slot),
            }))}
            title="New bargains per hour of the day"
          />
        )}
        {timing.recorded >= DAYS_FOR_HOURS * DAY ? (
          <WeekGrid week={timing.week} />
        ) : (
          <p className="mt-4 text-sm text-muted">
            {timing.recorded >= DAY
              ? `Only ${formatDuration(timing.recorded)} are recorded so far, so this says little yet. Weekdays are added after ${DAYS_FOR_HOURS} days.`
              : `The chart appears after one full day of records. There are ${formatDuration(timing.recorded)} so far.`}
          </p>
        )}
      </Section>

      <Section
        intro={
          count > latest.length
            ? `The latest ${latest.length} of ${count}.`
            : undefined
        }
        title="Latest bargains"
      >
        {latest.length === 0 ? (
          <p>None seen yet.</p>
        ) : (
          <LatestTable
            latest={latest}
            now={now}
          />
        )}
      </Section>

      <Section title="How this is worked out">
        <div className="max-w-prose space-y-3">
          <p>
            {`The auction is read every minute. Since ${formatDateTime(since)}, ${timing.judged} new servers could be compared. Servers already on offer then are left out, because nobody knows how long they had been there.`}
          </p>
          <p>
            Each new server is compared with the cheapest comparable one on
            offer at that moment. Comparable means the same CPU with at least as
            much memory, or at least as many cores, as much memory and as much
            storage on drives at least as fast. That one must stay on offer for
            at least an hour, or nobody would have time to choose it. Servers
            with a GPU are not compared.
          </p>
          <p>
            A server that is gone was most likely rented, but Hetzner can also
            withdraw one.
          </p>
        </div>
      </Section>
    </>
  );
};

export default AuctionTiming;
