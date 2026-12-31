import { apiResponse } from '@/lib/api-response.ts';
import { loadAuctionServer } from '~/queries/auction.ts';
import { currentTime, databaseOf } from '~/queries/shared.ts';

import type { Route } from './+types/auction-server';

export const loader = async ({ context, params }: Route.LoaderArgs) => {
  const now = currentTime();
  const id = Number(params.id);
  const found = Number.isSafeInteger(id)
    ? await loadAuctionServer(databaseOf(context), id, now)
    : null;

  return found === null
    ? apiResponse({ error: 'This server was never recorded' }, 404)
    : apiResponse({
        data: { ...found.server, prices: found.prices },
        generatedAt: now,
      });
};
