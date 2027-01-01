import { and, desc, eq, gte, inArray, isNotNull, or, sql } from 'drizzle-orm';

import type { Database } from '../db/client.ts';
import type { ProductKind } from '../sources/types.ts';

import { changes, products } from '../db/schema.ts';

export type ChangeEvent = {
  at: number;
  field: string;
  id: string;
  kind: ProductKind;
  locations: string[];
  name: string;
  newValue: null | number;
  oldValue: null | number;
  productId: string;
  // How many stock changes of that day this row stands for, when several.
  times?: number;
};

export const PRICE_FIELDS = [
  'priceMonthly',
  'setup',
  'trafficPrice',
  'trafficTb',
  'listed',
  'deprecated',
];
export const STOCK_FIELDS = ['available'];

const LOCATIONS_PER_EVENT = 6;

// Newest changes first. A change made in several locations is one event.
export const loadChanges = async (
  database: Database,
  options: {
    fields: string[];
    kind?: ProductKind | undefined;
    limit: number;
    productId?: string | undefined;
    since?: number | undefined;
  },
): Promise<ChangeEvent[]> => {
  const { fields, kind, limit, productId, since } = options;
  // The first poll finds everything at once; that is not news. Later arrivals
  // are, and they appear as a new `listed` value.
  const isNews = or(
    isNotNull(changes.oldValue),
    and(
      eq(changes.field, 'listed'),
      sql`${changes.at} > (select min(first.first_seen) from products first where first.kind = ${products.kind})`,
    ),
  );
  const rows = await database
    .select({
      at: changes.at,
      field: changes.field,
      id: changes.id,
      kind: products.kind,
      location: changes.location,
      name: products.name,
      newValue: changes.newValue,
      oldValue: changes.oldValue,
      productId: changes.productId,
    })
    .from(changes)
    .innerJoin(products, eq(products.id, changes.productId))
    .where(
      and(
        inArray(changes.field, fields),
        isNews,
        kind === undefined ? undefined : eq(products.kind, kind),
        productId === undefined ? undefined : eq(changes.productId, productId),
        since === undefined ? undefined : gte(changes.at, since),
      ),
    )
    .orderBy(desc(changes.at), changes.id)
    .limit(limit * LOCATIONS_PER_EVENT);

  const groups = Map.groupBy(rows, (row) =>
    [row.at, row.productId, row.field, row.oldValue, row.newValue].join('|'),
  );

  return groups
    .values()
    .take(limit)
    .map((group) => {
      const [
        {
          at,
          field,
          id,
          kind: productKind,
          name,
          newValue,
          oldValue,
          productId: product,
        },
      ] = group as [(typeof group)[number]];

      return {
        at,
        field,
        id: String(id),
        kind: productKind,
        locations: group.map(({ location }) => location),
        name,
        newValue,
        oldValue,
        productId: product,
      };
    })
    .toArray();
};
