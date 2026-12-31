import { afterEach, expect, it, vi } from 'vitest';

import { fetchTaxRates } from '../../workers/sources/tax.ts';

afterEach(() => {
  vi.unstubAllGlobals();
});

it('names a territory by its code when Hetzner has no English name', async () => {
  vi.stubGlobal('fetch', () =>
    Promise.resolve(
      Response.json([
        { country: { en: 'Germany' }, short: 'DE', tax: 19 },
        { country: { en: null }, short: 'XX', tax: 0 },
      ]),
    ),
  );

  const { items } = await fetchTaxRates();

  expect(items.map(({ country }) => country)).toEqual(['Germany', 'XX']);
});
