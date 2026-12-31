import { createContext, use, useCallback } from 'react';

export type Settings = {
  country: string;
  hasIpv4: boolean;
  theme: 'dark' | 'light' | 'system';
  vat: number;
};

export const DEFAULTS: Settings = {
  country: 'OT',
  hasIpv4: false,
  theme: 'system',
  vat: 0,
};

export const SettingsContext = createContext<{
  settings: Settings;
  update: (change: Partial<Settings>) => void;
}>({ settings: DEFAULTS, update: () => {} });

export const useSettings = () => use(SettingsContext);

const PERCENT = 100;

// Applies the visitor's VAT rate and IPv4 choice to a net price.
export const usePrice = () => {
  const { settings } = useSettings();

  return useCallback(
    (net: number, ipv4 = 0) =>
      (net + (settings.hasIpv4 ? ipv4 : 0)) * (1 + settings.vat / PERCENT),
    [settings.hasIpv4, settings.vat],
  );
};
