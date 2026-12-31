import { z } from 'zod';

import { fetchJson } from './fetch-json.ts';

const URL_TAX = 'https://website-price-api.hetzner.com/api/v1/tax-rates';

const taxSchema = z.array(
  z.object({
    country: z.object({ en: z.string().nullish() }),
    short: z.string(),
    tax: z.number(),
  }),
);

export const fetchTaxRates = async () => {
  const { data, raw } = await fetchJson(URL_TAX, taxSchema);

  return {
    // Some territories have no English name.
    items: data.map(({ country, short, tax }) => ({
      code: short,
      country: country.en ?? short,
      rate: tax,
    })),
    raw,
  };
};
