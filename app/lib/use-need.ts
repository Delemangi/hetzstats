import { useSearchParams } from 'react-router';

import type { Need } from './market.ts';

const DEFAULT_NEED: Need = { cores: 4, disk: 100, months: 12, ram: 16 };

// What the visitor is looking for, kept in the address so it can be shared.
export const useNeed = () => {
  const [params, setParams] = useSearchParams();

  const read = (name: keyof Need) => {
    const raw = params.get(name);
    const value = Number(raw);

    return raw === null || !Number.isFinite(value) || value < 0
      ? DEFAULT_NEED[name]
      : value;
  };

  const need: Need = {
    cores: read('cores'),
    disk: read('disk'),
    months: Math.max(1, read('months')),
    ram: read('ram'),
  };

  const set = (name: string, value: string) => {
    setParams(
      (previous) => {
        previous.set(name, value);

        return previous;
      },
      { preventScrollReset: true, replace: true },
    );
  };

  return { need, params, set };
};
