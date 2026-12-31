import type { ReactNode } from 'react';

import { useCallback, useMemo, useSyncExternalStore } from 'react';

import type { Settings } from '@/lib/settings.ts';

import { DEFAULTS, SettingsContext } from '@/lib/settings.ts';

const KEY = 'hetzstats';
const EVENT = 'hetzstats-settings';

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
    return localStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
};

const parse = (stored: string): Settings => {
  try {
    return { ...DEFAULTS, ...(JSON.parse(stored) as Partial<Settings>) };
  } catch {
    return DEFAULTS;
  }
};

SettingsContext.displayName = 'SettingsContext';

export const SettingsProvider = ({ children }: { children: ReactNode }) => {
  // The server always renders the defaults, so pages can be cached for all.
  const stored = useSyncExternalStore(subscribe, read, () => '');
  const settings = useMemo(() => parse(stored), [stored]);

  const update = useCallback((change: Partial<Settings>) => {
    const next = { ...parse(read()), ...change };

    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // Private browsing can refuse storage; the setting is then not kept.
    }

    if (next.theme === 'system') {
      document.documentElement.toggleAttribute('data-theme', false);
    } else {
      document.documentElement.dataset['theme'] = next.theme;
    }

    dispatchEvent(new Event(EVENT));
  }, []);

  const value = useMemo(() => ({ settings, update }), [settings, update]);

  return <SettingsContext value={value}>{children}</SettingsContext>;
};
