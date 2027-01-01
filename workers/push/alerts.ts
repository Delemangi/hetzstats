import { and, eq, inArray } from 'drizzle-orm';

import type { Database } from '../db/client.ts';
import type { JudgedServer } from '../queries/auction.ts';
import type { PushTarget } from './web-push.ts';

import { cityOf } from '../../app/data/locations.ts';
import { matchesFilter, readFilter } from '../../app/lib/auction-filter.ts';
import { drivesOf } from '../../app/lib/drives.ts';
import { formatPrice } from '../../app/lib/format.ts';
import { pushAlerts } from '../db/schema.ts';
import { loadAuction } from '../queries/auction.ts';
import { sendPush } from './web-push.ts';

// A run may only call out so often, so the oldest alerts go first.
const MOST_PER_RUN = 40;
const GONE = new Set([404, 410]);

export type PushMessage = {
  body: string;
  tag: string;
  title: string;
  url: string;
};

const titleOf = (server: JudgedServer) =>
  `${server.cpu}, ${server.ramGb} GB for ${formatPrice(server.price)} net`;

// What one alert says about the servers that were just listed.
export const messageFor = (
  query: string,
  listed: JudgedServer[],
): null | PushMessage => {
  const filter = readFilter(new URLSearchParams(query));
  const [first, ...rest] = listed
    .filter((server) => matchesFilter(server, filter))
    .toSorted((a, b) => a.price - b.price);

  if (first === undefined) {
    return null;
  }

  if (rest.length > 0) {
    return {
      body: `The cheapest: ${titleOf(first)}.`,
      tag: `search-${query}`,
      title: `${rest.length + 1} new auction servers match your search`,
      url: `/auction?${query}`,
    };
  }

  return {
    body:
      first.isBargain && first.nextPrice !== null
        ? `Bargain. The next comparable server costs ${formatPrice(first.nextPrice)}.`
        : `${drivesOf(first)}, ${cityOf(first.location)}`,
    tag: `server-${first.id}`,
    title: titleOf(first),
    url: `/auction/${first.id}`,
  };
};

// Tells every browser whose search matches a server that was just listed.
export const sendAlerts = async (
  key: string,
  database: Database,
  freshIds: number[],
  now: number,
) => {
  const alerts = await database
    .select()
    .from(pushAlerts)
    .orderBy(pushAlerts.createdAt);

  if (alerts.length === 0) {
    return;
  }

  const fresh = new Set(freshIds);
  const onOffer = await loadAuction(database, now);
  const listed = onOffer.filter(({ id }) => fresh.has(id));
  const due = alerts
    .map((alert) => ({ alert, message: messageFor(alert.query, listed) }))
    .filter(
      (entry): entry is { alert: typeof entry.alert; message: PushMessage } =>
        entry.message !== null,
    );

  if (due.length > MOST_PER_RUN) {
    console.error(`alerts: ${due.length - MOST_PER_RUN} not sent this minute`);
  }

  const gone = await Promise.all(
    due.slice(0, MOST_PER_RUN).map(async ({ alert, message }) => {
      try {
        const answer = await sendPush(key, alert, message, now);

        if (!answer.ok && !GONE.has(answer.status)) {
          console.error(`alerts: push service answered ${answer.status}`);
        }

        return GONE.has(answer.status) ? alert.endpoint : null;
      } catch (error) {
        console.error('alerts: push failed', error);

        return null;
      }
    }),
  );
  const endpoints = [...new Set(gone.filter((endpoint) => endpoint !== null))];

  // The browser dropped the subscription, so the address is of no use.
  if (endpoints.length > 0) {
    await database
      .delete(pushAlerts)
      .where(inArray(pushAlerts.endpoint, endpoints));
  }
};

// The first message proves an address works before it is kept.
export const isReached = async (
  key: string,
  target: PushTarget,
  message: PushMessage,
  now: number,
) => {
  try {
    const sent = await sendPush(key, target, message, now);

    if (!sent.ok) {
      console.error(`alerts: test answered ${sent.status}`, await sent.text());
    }

    return sent.ok;
  } catch (error) {
    // Keys that are not keys cannot be encrypted for.
    console.error('alerts: test failed', error);

    return false;
  }
};

export const removeAlert = async (
  database: Database,
  endpoint: string,
  query: string | undefined,
) => {
  await database
    .delete(pushAlerts)
    .where(
      query === undefined
        ? eq(pushAlerts.endpoint, endpoint)
        : and(eq(pushAlerts.endpoint, endpoint), eq(pushAlerts.query, query)),
    );
};
