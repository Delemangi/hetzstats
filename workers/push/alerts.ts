import { and, eq, inArray, like } from 'drizzle-orm';

import type { Database } from '../db/client.ts';
import type { JudgedServer } from '../queries/auction.ts';
import type { PushTarget } from './web-push.ts';

import { cityOf } from '../../app/data/locations.ts';
import { matchesFilter, readFilter } from '../../app/lib/auction-filter.ts';
import { drivesOf } from '../../app/lib/drives.ts';
import { formatPrice } from '../../app/lib/format.ts';
import {
  readStockAlert,
  STOCK_MARK,
  stockHref,
  stockName,
} from '../../app/lib/stock-alert.ts';
import { changes, pushAlerts } from '../db/schema.ts';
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

type Due = { alert: PushTarget; message: PushMessage };

// Sends what is due, oldest alert first, and forgets addresses that are gone.
const deliver = async (
  key: string,
  database: Database,
  due: Due[],
  now: number,
) => {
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

// Tells every browser whose search matches a server that was just listed.
export const sendAlerts = async (
  key: string,
  database: Database,
  freshIds: number[],
  now: number,
) => {
  const stored = await database
    .select()
    .from(pushAlerts)
    .orderBy(pushAlerts.createdAt);
  // A stock alert names a location too, and is no auction search.
  const alerts = stored.filter(({ query }) => readStockAlert(query) === null);

  if (alerts.length === 0) {
    return;
  }

  const fresh = new Set(freshIds);
  const onOffer = await loadAuction(database, now);
  const listed = onOffer.filter(({ id }) => fresh.has(id));

  await deliver(
    key,
    database,
    alerts.flatMap((alert) => {
      const message = messageFor(alert.query, listed);

      return message === null ? [] : { alert, message };
    }),
    now,
  );
};

// What a stock alert says when its type is sold again in its location.
export const stockMessageFor = (
  query: string,
  back: Array<{ location: string; productId: string }>,
): null | PushMessage => {
  const alert = readStockAlert(query);

  if (
    alert === null ||
    back.every(
      ({ location, productId }) =>
        !(location === alert.location && productId === alert.productId),
    )
  ) {
    return null;
  }

  return {
    body: 'Popular types can sell out again within minutes.',
    // One notification per type and place: a newer one replaces it.
    tag: `stock-${alert.productId}-${alert.location}`,
    title: `${stockName(alert)} is back in stock in ${cityOf(alert.location)}`,
    url: stockHref(alert),
  };
};

// Tells every browser that waits for a cloud type which this poll found back
// in stock.
export const sendStockAlerts = async (
  key: string,
  database: Database,
  now: number,
) => {
  const alerts = await database
    .select()
    .from(pushAlerts)
    // The stock part may come after the location.
    .where(like(pushAlerts.query, `%${STOCK_MARK}%`))
    .orderBy(pushAlerts.createdAt);

  if (alerts.length === 0) {
    return;
  }

  const back = await database
    .select({ location: changes.location, productId: changes.productId })
    .from(changes)
    .where(
      and(
        eq(changes.at, now),
        eq(changes.field, 'available'),
        eq(changes.newValue, 1),
        eq(changes.oldValue, 0),
      ),
    );

  await deliver(
    key,
    database,
    alerts.flatMap((alert) => {
      const message = stockMessageFor(alert.query, back);

      return message === null ? [] : { alert, message };
    }),
    now,
  );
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
