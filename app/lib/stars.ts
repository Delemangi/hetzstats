import { useCallback, useMemo, useSyncExternalStore } from 'react';

const KEY = 'hetzstats-stars';
const EVENT = 'hetzstats-stars';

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

const parse = (stored: string): number[] => {
  try {
    const ids: unknown = JSON.parse(stored);

    return Array.isArray(ids)
      ? ids.filter((id): id is number => typeof id === 'number')
      : [];
  } catch {
    return [];
  }
};

// Auction servers the visitor marked. Kept in the browser only.
export const useStars = () => {
  const stored = useSyncExternalStore(subscribe, read, () => '[]');
  const stars = useMemo(() => new Set(parse(stored)), [stored]);

  const toggle = useCallback((id: number) => {
    const ids = parse(read());
    const next = ids.includes(id)
      ? ids.filter((other) => other !== id)
      : [...ids, id];

    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // Private browsing can refuse storage; the star is then not kept.
    }

    dispatchEvent(new Event(EVENT));
  }, []);

  return { stars, toggle };
};
