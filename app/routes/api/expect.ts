import { apiResponse } from '@/lib/api-response.ts';
import { readFilter } from '@/lib/auction-filter.ts';
import { expectedPrice } from '@/lib/expect.ts';
import {
  currentTime,
  databaseOf,
  GUIDE_DAYS,
  loadMarket,
} from '~/queries/shared.ts';

import type { Route } from './+types/expect';

// What auction servers matching a search went for in the last 30 days.
export const loader = async ({ context, request }: Route.LoaderArgs) => {
  const now = currentTime();
  const market = await loadMarket(databaseOf(context), now);

  return apiResponse({
    data: expectedPrice(
      market,
      readFilter(new URL(request.url).searchParams),
      now,
      GUIDE_DAYS,
    ),
    generatedAt: now,
  });
};
