import { useCallback, useMemo, useSyncExternalStore } from 'react';

const KEY = 'hetzstats-alerts';
const EVENT = 'hetzstats-alerts';
const API = '/api/v1/push';

const subscribe = (listener: () => void) => {
  addEventListener('storage', listener);
  addEventListener(EVENT, listener);

  return () => {
    removeEventListener('storage', listener);
    removeEventListener(EVENT, listener);
  };
};

const read = () => {
  try {
    return localStorage.getItem(KEY) ?? '[]';
  } catch {
    return '[]';
  }
};

const parse = (stored: string): string[] => {
  try {
    const queries: unknown = JSON.parse(stored);

    return Array.isArray(queries)
      ? queries.filter((query): query is string => typeof query === 'string')
      : [];
  } catch {
    return [];
  }
};

const write = (queries: string[]) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(queries));
  } catch {
    // Without storage the alert still works; the page just forgets it is on.
  }

  dispatchEvent(new Event(EVENT));
};

const isSupported = () =>
  'serviceWorker' in navigator &&
  'PushManager' in globalThis &&
  'Notification' in globalThis;

const stop = () => {
  // Nothing to stop: support does not change while the page is open.
};
const never = () => stop;

const send = async (method: string, body: object) =>
  fetch(API, {
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
    method,
  });

export type AlertResult = 'blocked' | 'failed' | 'ok';

const turnOn = async (key: string, query: string): Promise<AlertResult> => {
  if ((await Notification.requestPermission()) !== 'granted') {
    return 'blocked';
  }

  await navigator.serviceWorker.register('/sw.js');

  const { pushManager } = await navigator.serviceWorker.ready;
  const subscription =
    (await pushManager.getSubscription()) ??
    (await pushManager.subscribe({
      applicationServerKey: key,
      userVisibleOnly: true,
    }));
  const { endpoint, keys } = subscription.toJSON();
  const answer = await send('POST', {
    auth: keys?.['auth'],
    endpoint,
    p256dh: keys?.['p256dh'],
    query,
  });

  if (!answer.ok) {
    return 'failed';
  }

  write([...new Set([...parse(read()), query])]);

  return 'ok';
};

const turnOff = async (query: string) => {
  const left = parse(read()).filter((other) => other !== query);

  write(left);

  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();

  if (subscription === null || subscription === undefined) {
    return;
  }

  await send('DELETE', { endpoint: subscription.endpoint, query });

  if (left.length === 0) {
    await subscription.unsubscribe();
  }
};

// Alerts this browser asked for. The list is kept in the browser; the server
// only knows where to send each one.
export const usePushAlerts = (key: null | string) => {
  const stored = useSyncExternalStore(subscribe, read, () => '[]');
  const queries = useMemo(() => parse(stored), [stored]);
  const isAvailable = useSyncExternalStore(
    never,
    () => key !== null && isSupported(),
    () => key !== null,
  );

  const enable = useCallback(
    async (query: string): Promise<AlertResult> => {
      if (key === null) {
        return 'failed';
      }

      try {
        return await turnOn(key, query);
      } catch {
        return 'failed';
      }
    },
    [key],
  );

  const disable = useCallback(async (query: string) => {
    try {
      await turnOff(query);
    } catch {
      // The server forgets the address by itself once the browser drops it.
    }
  }, []);

  return { disable, enable, isAvailable, queries };
};
