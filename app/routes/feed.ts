import type { FeedEntry } from '@/lib/atom.ts';
import type { Database } from '~/db/client.ts';

import { cityOf } from '@/data/locations.ts';
import { buildAtom } from '@/lib/atom.ts';
import { matchesFilter, readFilter } from '@/lib/auction-filter.ts';
import {
  collapseFlips,
  describeChange,
  hrefOf,
} from '@/lib/describe-change.ts';
import { drivesOf } from '@/lib/drives.ts';
import { formatPrice } from '@/lib/format.ts';
import { loadAuction } from '~/queries/auction.ts';
import { loadChanges, PRICE_FIELDS, STOCK_FIELDS } from '~/queries/changes.ts';
import { currentTime, databaseOf } from '~/queries/shared.ts';

import type { Route } from './+types/feed';

const LIMIT = 50;
const READ_PER_SHOWN = 6;

const auctionEntries = async (
  database: Database,
  params: URLSearchParams,
  origin: string,
  now: number,
): Promise<FeedEntry[]> => {
  const filter = readFilter(params);

  const servers = await loadAuction(database, now);

  return servers
    .filter((server) => matchesFilter(server, filter))
    .toSorted((a, b) => b.firstSeen - a.firstSeen)
    .slice(0, LIMIT)
    .map((server) => ({
      // Matching a price limit depends on the price, so the entry is new when
      // the server first gets there, not only when it is first listed.
      at: filter.max > 0 ? server.priceSince : server.firstSeen,
      id: `${origin}/auction/${server.id}`,
      link: `${origin}/auction/${server.id}`,
      summary: `${drivesOf(server)}, ${cityOf(server.location)}, server ${server.id}`,
      title: `${server.cpu}, ${server.ramGb} GB RAM for ${formatPrice(server.price)}`,
    }));
};

const fieldsFor = (stock: null | string) => {
  if (stock === 'only') {
    return STOCK_FIELDS;
  }

  return stock === '1' ? [...PRICE_FIELDS, ...STOCK_FIELDS] : PRICE_FIELDS;
};

const changeEntries = async (
  database: Database,
  params: URLSearchParams,
  origin: string,
): Promise<FeedEntry[]> => {
  const kind = params.get('kind');
  const events = await loadChanges(database, {
    fields: fieldsFor(params.get('stock')),
    kind:
      kind === 'addon' || kind === 'cloud' || kind === 'dedicated'
        ? kind
        : undefined,
    limit: LIMIT * READ_PER_SHOWN,
    productId: params.get('product') ?? undefined,
  });

  // A reader would get a new entry for every flip; one a day is news enough.
  return collapseFlips(events)
    .slice(0, LIMIT)
    .map((event) => ({
      at: event.at,
      id: `${origin}/changes#${event.id}`,
      link: `${origin}${hrefOf(event.kind, event.productId)}`,
      summary: event.locations.map(cityOf).join(', '),
      title: `${event.name}: ${describeChange(event)}`,
    }));
};

export const loader = async ({ context, request }: Route.LoaderArgs) => {
  const url = new URL(request.url);
  const database = databaseOf(context);
  const now = currentTime();
  const isAuction = url.searchParams.get('type') === 'auction';
  const entries = await (isAuction
    ? auctionEntries(database, url.searchParams, url.origin, now)
    : changeEntries(database, url.searchParams, url.origin));

  return new Response(
    buildAtom({
      entries,
      now,
      self: url.href,
      title: isAuction ? 'Hetzner auction servers' : 'Hetzner changes',
    }),
    {
      headers: {
        'Cache-Control': 'public, max-age=300, s-maxage=60',
        'Content-Type': 'application/atom+xml; charset=utf-8',
      },
    },
  );
};
