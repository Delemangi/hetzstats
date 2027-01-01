import { useEffect, useRef, useState } from 'react';
import { useRevalidator } from 'react-router';

import type { JudgedServer } from '~/queries/auction.ts';

import { formatPrice } from '@/lib/format.ts';
import { usePrice } from '@/lib/settings.ts';
import { refreshIfReachable } from '@/lib/use-auto-refresh.ts';

const INTERVAL = 60_000;

type State = 'blocked' | 'off' | 'on';

const TEXTS: Record<State, string> = {
  blocked: 'Your browser blocks notifications from this site.',
  off: 'Works while this page is open in a tab. Nothing about you is stored.',
  on: 'Checking every minute. Keep this tab open.',
};

// Tells about new bargains for as long as the page is open.
export const BargainAlert = ({ servers }: { servers: JudgedServer[] }) => {
  const [state, setState] = useState<State>('off');
  const knownRef = useRef(new Set<number>());
  const { revalidate } = useRevalidator();
  const toShown = usePrice();

  useEffect(() => {
    const fresh = servers.filter(({ id }) => !knownRef.current.has(id));

    for (const { id } of fresh) {
      knownRef.current.add(id);
    }

    if (state !== 'on') {
      return;
    }

    for (const server of fresh) {
      const notification = new Notification(
        `${server.cpu}, ${server.ramGb} GB for ${formatPrice(toShown(server.price, server.ipv4Price))}`,
        {
          body:
            server.nextPrice === null
              ? ''
              : `The next comparable server costs ${formatPrice(toShown(server.nextPrice, server.ipv4Price))}.`,
          tag: String(server.id),
        },
      );

      // eslint-disable-next-line unicorn/prefer-add-event-listener -- the notification outlives the effect
      notification.onclick = () => {
        window.open(`/auction/${server.id}`);
      };
    }
  }, [servers, state, toShown]);

  // The page itself only refreshes while it is being looked at.
  useEffect(() => {
    if (state !== 'on') {
      return undefined;
    }

    const timer = setInterval(() => {
      if (document.visibilityState === 'hidden') {
        void refreshIfReachable(revalidate);
      }
    }, INTERVAL);

    return () => {
      clearInterval(timer);
    };
  }, [revalidate, state]);

  const toggle = async () => {
    if (state === 'on') {
      setState('off');

      return;
    }

    if (!('Notification' in globalThis)) {
      setState('blocked');

      return;
    }

    const answer = await Notification.requestPermission();

    if (answer !== 'granted') {
      setState('blocked');

      return;
    }

    try {
      // Phones know the class but refuse to create one from a page.
      new Notification('You will hear about new bargains here').close();
      setState('on');
    } catch {
      setState('blocked');
    }
  };

  return (
    <div>
      <button
        aria-pressed={state === 'on'}
        className={state === 'on' ? 'button' : 'button button-main'}
        onClick={() => {
          void toggle();
        }}
        type="button"
      >
        {state === 'on' ? 'Stop telling me' : 'Tell me about new bargains'}
      </button>
      <p
        aria-live="polite"
        className="mt-2 text-sm text-muted"
      >
        {TEXTS[state]}
      </p>
    </div>
  );
};
