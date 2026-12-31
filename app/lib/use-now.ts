import { useSyncExternalStore } from 'react';

const SECOND = 1_000;
const listeners = new Set<() => void>();
const clock: { timer?: ReturnType<typeof setInterval> | undefined } = {};

// One timer for the whole page, however many countdowns it shows.
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  clock.timer ??= setInterval(() => {
    for (const notify of listeners) {
      notify();
    }
  }, SECOND);

  return () => {
    listeners.delete(listener);

    if (listeners.size > 0) {
      return;
    }

    clearInterval(clock.timer);
    clock.timer = undefined;
  };
};

// Text that depends on the current time and changes only when it must. The
// server and the first paint use the time at which the page was made.
export const useTimeText = (
  initial: number,
  describe: (now: number) => string,
) =>
  useSyncExternalStore(
    subscribe,
    () => describe(Math.floor(Date.now() / SECOND)),
    () => describe(initial),
  );
