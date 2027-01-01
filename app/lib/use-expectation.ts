import { useEffect, useState } from 'react';

import type { Expectation } from './expect.ts';

// What servers matching a search went for, fetched when the search changes.
// Null while loading, and when the search names no hardware.
export const useExpectation = (query: string) => {
  const [found, setFound] = useState<null | {
    data: Expectation | null;
    query: string;
  }>(null);

  useEffect(() => {
    if (query === '') {
      return undefined;
    }

    const controller = new AbortController();
    const load = async () => {
      try {
        const response = await fetch(`/api/v1/expect?${query}`, {
          signal: controller.signal,
        });

        if (response.ok) {
          const body: { data: Expectation | null } = await response.json();

          setFound({ data: body.data, query });
        }
      } catch {
        // Offline or replaced by a newer search: the strip stays hidden.
      }
    };

    void load();

    return () => {
      controller.abort();
    };
  }, [query]);

  return found?.query === query ? found : null;
};
