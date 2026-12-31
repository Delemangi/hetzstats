import { and, asc, eq, inArray, isNotNull, isNull, max } from 'drizzle-orm';

import type { Point } from '../../app/lib/history.ts';
import type { Database } from '../db/client.ts';
import type { SourceName } from '../jobs/source-health.ts';
import type { ProductKind } from '../sources/types.ts';

import { byLocation } from '../../app/data/locations.ts';
import { changes, offers, products, sourceGaps } from '../db/schema.ts';

export type Offer = typeof offers.$inferSelect;
export type Product = typeof products.$inferSelect;
export type ProductWithOffers = Product & { offers: Offer[] };

export const loadProducts = async (
  database: Database,
  kind: ProductKind,
): Promise<ProductWithOffers[]> => {
  const rows = await database
    .select({ offer: offers, product: products })
    .from(products)
    .innerJoin(offers, eq(offers.productId, products.id))
    .where(
      and(
        eq(products.kind, kind),
        isNull(products.retiredAt),
        eq(offers.listed, 1),
      ),
    )
    .orderBy(asc(products.name));

  return Map.groupBy(rows, ({ product }) => product.id)
    .values()
    .map((group) => {
      // A group always has at least the row that created it.
      const [{ product }] = group as [(typeof group)[number]];

      return {
        ...product,
        offers: group
          .map(({ offer }) => offer)
          .toSorted((a, b) => byLocation(a.location, b.location)),
      };
    })
    .toArray();
};

export type SeriesByField = Partial<
  Record<string, Array<{ location: string; points: Point[] }>>
>;

export const loadProductHistory = async (
  database: Database,
  id: string,
  fields: string[],
): Promise<null | {
  history: SeriesByField;
  offers: Offer[];
  product: Product;
}> => {
  const [product, productOffers, rows] = await Promise.all([
    database.select().from(products).where(eq(products.id, id)).get(),
    database.select().from(offers).where(eq(offers.productId, id)),
    database
      .select({
        at: changes.at,
        field: changes.field,
        location: changes.location,
        value: changes.newValue,
      })
      .from(changes)
      .where(and(eq(changes.productId, id), inArray(changes.field, fields)))
      .orderBy(asc(changes.at)),
  ]);

  if (product === undefined) {
    return null;
  }

  const history = Object.fromEntries(
    fields.map((field) => [
      field,
      [
        ...Map.groupBy(
          rows.filter((row) => row.field === field),
          ({ location }) => location,
        ),
      ]
        .map(([location, points]) => ({
          location,
          points: points.map(({ at, value }) => ({ at, value })),
        }))
        .toSorted((a, b) => byLocation(a.location, b.location)),
    ]),
  );

  return {
    history,
    offers: productOffers.toSorted((a, b) =>
      byLocation(a.location, b.location),
    ),
    product,
  };
};

export const loadGaps = (database: Database, source: SourceName) =>
  database
    .select({ from: sourceGaps.from, to: sourceGaps.to })
    .from(sourceGaps)
    .where(eq(sourceGaps.source, source));

// When the stock of each offer last changed, keyed by `product|location`.
// Offers whose stock never changed since recording began are left out.
export const loadStockSince = async (
  database: Database,
): Promise<Partial<Record<string, number>>> => {
  const rows = await database
    .select({
      at: max(changes.at),
      location: changes.location,
      productId: changes.productId,
    })
    .from(changes)
    .where(and(eq(changes.field, 'available'), isNotNull(changes.oldValue)))
    .groupBy(changes.productId, changes.location);

  return Object.fromEntries(
    rows.map(({ at, location, productId }) => [
      `${productId}|${location}`,
      at ?? 0,
    ]),
  );
};
