import { apiResponse } from '@/lib/api-response.ts';
import { loadProductHistory } from '~/queries/products.ts';
import { currentTime, databaseOf } from '~/queries/shared.ts';

import type { Route } from './+types/product';

const FIELDS = [
  'available',
  'listed',
  'priceHourly',
  'priceMonthly',
  'priceMonthlyUsd',
  'setup',
  'trafficPrice',
  'trafficTb',
];

export const loader = async ({ context, params }: Route.LoaderArgs) => {
  const data = await loadProductHistory(
    databaseOf(context),
    `${params.kind}:${params.name}`,
    FIELDS,
  );

  return data === null
    ? apiResponse({ error: 'Unknown product. See /api' }, 404)
    : apiResponse({ data, generatedAt: currentTime() });
};
