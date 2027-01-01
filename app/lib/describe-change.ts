import type { ChangeEvent } from '~/queries/changes.ts';

import { formatPrice } from './format.ts';

export const hrefOf = (kind: string, productId: string) =>
  kind === 'addon' ? '/extras' : `/${productId.replace(':', '/')}`;

const LABELS: Record<string, string> = {
  priceMonthly: 'Monthly price',
  setup: 'Setup fee',
  trafficPrice: 'Extra traffic per TB',
};

// Plain sentence for one change, also used in the feed.
export const describeChange = ({
  field,
  newValue,
  oldValue,
  times,
}: ChangeEvent) => {
  switch (field) {
    case 'available': {
      const state = newValue === 1 ? 'Back in stock' : 'Out of stock';

      return times === undefined
        ? state
        : `${state}, changed ${times} times that day`;
    }

    case 'deprecated':
      return newValue === 1 ? 'Marked for retirement' : 'No longer retiring';

    case 'listed':
      return newValue === 1 ? 'Now sold here' : 'No longer sold here';

    case 'trafficTb':
      return `Included traffic ${oldValue ?? 0} TB to ${newValue ?? 0} TB`;

    default:
      return `${LABELS[field] ?? field} ${formatPrice(oldValue ?? 0)} to ${formatPrice(newValue ?? 0)}`;
  }
};

const DAY = 86_400;

const flipKey = ({ at, locations, productId }: ChangeEvent) =>
  [productId, locations.join('+'), Math.floor(at / DAY)].join('-');

// Stock of a popular type goes back and forth all day. A log keeps one row per
// product, place and day: the newest, which says how often it changed.
// Expects the newest first, and keeps that order.
export const collapseFlips = (events: ChangeEvent[]): ChangeEvent[] => {
  const groups = Map.groupBy(events, (event) =>
    event.field === 'available' ? flipKey(event) : event.id,
  );

  return [...groups].map(([key, group]) => {
    const [newest] = group as [ChangeEvent];

    return group.length === 1
      ? newest
      : { ...newest, id: `flips-${key}`, times: group.length };
  });
};

// Stock of a popular type flips every few minutes. A short list keeps only the
// newest change of each product and field in each place, so one type cannot
// fill it and no row is contradicted by a newer one.
export const newestOfEach = <
  Event extends { field: string; locations: string[]; productId: string },
>(
  events: Event[],
) => {
  const seen = new Set<string>();

  return events.flatMap((event) => {
    const keyOf = (location: string) =>
      [event.productId, event.field, location].join('|');
    // A change without a place counts as one place.
    const places = event.locations.length === 0 ? [''] : event.locations;
    const fresh = places.filter((location) => !seen.has(keyOf(location)));

    for (const location of fresh) {
      seen.add(keyOf(location));
    }

    return fresh.length === 0
      ? []
      : {
          ...event,
          locations: event.locations.filter((location) =>
            fresh.includes(location),
          ),
        };
  });
};
