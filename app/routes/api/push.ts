import { count, eq } from 'drizzle-orm';
import { z } from 'zod';

import { canonicalQuery } from '@/lib/auction-filter.ts';
import { cloudflareContext } from '~/context.ts';
import { pushAlerts } from '~/db/schema.ts';
import { removeAlert } from '~/push/alerts.ts';
import { isPushEndpoint, sendPush, storedKey } from '~/push/web-push.ts';
import { currentTime, databaseOf } from '~/queries/shared.ts';

import type { Route } from './+types/push';

const MOST_PER_BROWSER = 10;
const MOST_IN_ALL = 20_000;

const Endpoint = z.string().max(1_000).refine(isPushEndpoint);
const Alert = z.object({
  auth: z.string().min(16).max(64),
  endpoint: Endpoint,
  p256dh: z.string().min(80).max(128),
  query: z.string().max(300),
});
const Removal = z.object({
  endpoint: Endpoint,
  query: z.string().max(300).optional(),
});

const WELCOME = {
  body: 'You will get a notification like this one when a server is listed.',
  tag: 'welcome',
  title: 'Alerts are on',
  url: '/auction/timing',
};

const answer = (body: object, status = 200) =>
  Response.json(body, { headers: { 'Cache-Control': 'no-store' }, status });

const readBody = async (request: Request): Promise<unknown> => {
  try {
    return await request.json();
  } catch {
    return null;
  }
};

// The first message proves the address works before it is kept.
const isReached = async (
  key: string,
  alert: z.infer<typeof Alert>,
  now: number,
) => {
  try {
    const sent = await sendPush(key, alert, WELCOME, now);

    if (!sent.ok) {
      const reason = await sent.text();

      console.error(`push: test message answered ${sent.status}`, reason);
    }

    return sent.ok;
  } catch (error) {
    // Keys that are not keys cannot be encrypted for.
    console.error('push: test message failed', error);

    return false;
  }
};

const add = async (
  key: string,
  database: ReturnType<typeof databaseOf>,
  body: unknown,
) => {
  const parsed = Alert.safeParse(body);

  if (!parsed.success) {
    return answer({ error: 'Not a browser push subscription' }, 400);
  }

  const alert = {
    ...parsed.data,
    query: canonicalQuery(new URLSearchParams(parsed.data.query)),
  };
  const [[mine], [all]] = await Promise.all([
    database
      .select({ rows: count() })
      .from(pushAlerts)
      .where(eq(pushAlerts.endpoint, alert.endpoint)),
    database.select({ rows: count() }).from(pushAlerts),
  ]);

  if (
    (mine?.rows ?? 0) >= MOST_PER_BROWSER ||
    (all?.rows ?? 0) >= MOST_IN_ALL
  ) {
    return answer({ error: 'Too many alerts' }, 429);
  }

  const now = currentTime();
  const isSent = await isReached(key, alert, now);

  if (!isSent) {
    return answer({ error: 'The browser did not accept a test message' }, 502);
  }

  await database
    .insert(pushAlerts)
    .values({ ...alert, createdAt: now })
    .onConflictDoNothing();

  return answer({ query: alert.query }, 201);
};

export const action = async ({ context, request }: Route.ActionArgs) => {
  const key = storedKey(context.get(cloudflareContext).env);
  const database = databaseOf(context);
  const body = await readBody(request);

  if (request.method === 'DELETE') {
    const parsed = Removal.safeParse(body);

    if (!parsed.success) {
      return answer({ error: 'Not a browser push subscription' }, 400);
    }

    await removeAlert(database, parsed.data.endpoint, parsed.data.query);

    return answer({});
  }

  if (request.method !== 'POST') {
    return answer({ error: 'Use POST or DELETE' }, 405);
  }

  return key === ''
    ? answer({ error: 'Alerts are not set up' }, 503)
    : add(key, database, body);
};

export const loader = () => answer({ error: 'Use POST or DELETE' }, 405);
