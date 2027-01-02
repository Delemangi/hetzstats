import { useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router';

import { cityOf } from '@/data/locations.ts';
import { describeFilter, readFilter } from '@/lib/auction-filter.ts';

const KEY = 'hetzstats-searches';
const subscribe = (listener: () => void) => {
  addEventListener('storage', listener);
  addEventListener(KEY, listener);
  return () => {
    removeEventListener('storage', listener);
    removeEventListener(KEY, listener);
  };
};
const read = () => {
  try {
    return localStorage.getItem(KEY) ?? '[]';
  } catch {
    return '[]';
  }
};
const searches = (raw: string): string[] => {
  try {
    const list: unknown = JSON.parse(raw);
    return Array.isArray(list)
      ? list.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
};

export const SavedSearches = ({ query }: { query: string }) => {
  const stored = useSyncExternalStore(subscribe, read, () => '[]');
  const saved = searches(stored);
  const [error, setError] = useState(false);
  const toggle = (value: string) => {
    const current = searches(read());
    const next = current.includes(value)
      ? current.filter((item) => item !== value)
      : [value, ...current];
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
      dispatchEvent(new Event(KEY));
      setError(false);
    } catch {
      setError(true);
    }
  };
  return (
    <>
      {query !== '' && (
        <button
          aria-pressed={saved.includes(query)}
          className="text-link"
          onClick={() => {
            toggle(query);
          }}
          type="button"
        >
          {saved.includes(query) ? 'Unsave search' : 'Save search'}
        </button>
      )}
      {saved.length > 0 && (
        <details className="basis-full">
          <summary>Saved searches ({saved.length})</summary>
          <ul className="divide-y divide-line">
            {saved.map((item) => (
              <li
                className="flex items-center justify-between gap-2 py-2"
                key={item}
              >
                <Link
                  className="text-link break-anywhere"
                  to={`/auction?${item}`}
                >
                  {describeFilter(
                    readFilter(new URLSearchParams(item)),
                    cityOf,
                  )}
                </Link>
                <button
                  className="chip"
                  onClick={() => {
                    toggle(item);
                  }}
                  type="button"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
      {error && (
        <span role="alert">
          Allow site storage to save searches on this device.
        </span>
      )}
    </>
  );
};
