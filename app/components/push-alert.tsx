import type { ReactNode } from 'react';

import { useState } from 'react';
import { Link, useRouteLoaderData } from 'react-router';

import type { AlertResult } from '@/lib/push.ts';
import type { loader } from '@/routes/layout.tsx';

import { cityOf } from '@/data/locations.ts';
import { describeFilter, readFilter } from '@/lib/auction-filter.ts';
import { usePushAlerts } from '@/lib/push.ts';
import {
  describeStockAlert,
  readStockAlert,
  stockHref,
} from '@/lib/stock-alert.ts';

const BUSY = 'Switching. The first time can take half a minute.';
const TEXTS: Record<'off' | 'on' | AlertResult, string> = {
  blocked: 'Your browser blocks notifications from this site.',
  failed: 'That did not work. Try again in a minute.',
  off: 'A notification on this device, also when this site is closed. No account.',
  ok: 'On. A test notification is on its way.',
  on: 'On for this browser.',
};

const usePushKey = () =>
  useRouteLoaderData<typeof loader>('routes/layout')?.pushKey ?? null;

// Switches notifications for one auction search or stock alert on and off.
export const PushAlert = ({
  className,
  fallback = null,
  isQuiet = false,
  labels,
  query,
}: {
  className?: string;
  // Shown where the browser cannot notify with the site closed.
  fallback?: ReactNode;
  isQuiet?: boolean;
  labels: [turnOn: string, turnOff: string];
  query: string;
}) => {
  const { disable, enable, isAvailable, queries } = usePushAlerts(usePushKey());
  const [result, setResult] = useState<AlertResult | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  if (!isAvailable) {
    return <>{fallback}</>;
  }

  const isOn = queries.includes(query);
  const [turnOn, turnOff] = labels;

  const toggle = async () => {
    setIsBusy(true);

    if (isOn) {
      await disable(query);
      setResult(null);
    } else {
      setResult(await enable(query));
    }

    setIsBusy(false);
  };

  const quiet = isQuiet ? 'text-link' : 'button';
  const state = result ?? (isOn ? 'on' : 'off');
  const text = isBusy ? BUSY : TEXTS[state];

  return (
    <div className={className ?? (isQuiet ? 'text-end' : '')}>
      <button
        aria-pressed={isOn}
        className={isOn || isQuiet ? quiet : 'button button-main'}
        disabled={isBusy}
        onClick={() => {
          void toggle();
        }}
        type="button"
      >
        {isOn ? turnOff : turnOn}
      </button>
      {(!isQuiet || isBusy || result !== null) && (
        <p
          aria-live="polite"
          className="mt-2 text-sm text-muted"
        >
          {text}
        </p>
      )}
    </div>
  );
};

const hrefOf = (query: string) => {
  const stock = readStockAlert(query);

  return stock === null ? `/auction?${query}` : stockHref(stock);
};

const nameOf = (query: string) => {
  const stock = readStockAlert(query);

  return stock === null
    ? describeFilter(readFilter(new URLSearchParams(query)), cityOf)
    : describeStockAlert(stock);
};

// Every alert this browser has, with a way to end each.
export const PushAlertList = () => {
  const { disable, isAvailable, queries } = usePushAlerts(usePushKey());

  if (!isAvailable || queries.length === 0) {
    return null;
  }

  return (
    <div className="mt-8">
      <h3 className="text-lg">Your alerts on this browser</h3>
      <ul className="mt-2 max-w-xl divide-y divide-line border-y border-line">
        {queries.map((query) => (
          <li
            className="flex items-center justify-between gap-4 py-2.5"
            key={query}
          >
            <Link
              className="hover:underline"
              to={hrefOf(query)}
            >
              {nameOf(query)}
            </Link>
            <button
              className="text-link whitespace-nowrap"
              onClick={() => {
                void disable(query);
              }}
              type="button"
            >
              Stop
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};
