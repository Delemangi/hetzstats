import type { changes, offers, products } from '../db/schema.ts';
import type { OfferState, ParsedProduct } from '../sources/types.ts';

export type OfferRow = typeof offers.$inferSelect;
export type ProductRow = typeof products.$inferSelect;

const flag = (value: boolean | null) => (value === null ? null : Number(value));

const toColumns = (offer: OfferState) => ({
  available: flag(offer.available),
  deprecated: Number(offer.deprecated),
  listed: 1,
  priceHourly: offer.priceHourly,
  priceMonthly: offer.priceMonthly,
  priceMonthlyUsd: offer.priceMonthlyUsd,
  recommended: Number(offer.recommended),
  setup: offer.setup,
  trafficPrice: offer.trafficPrice,
  trafficTb: offer.trafficTb,
});

type Columns = ReturnType<typeof toColumns>;
type Field = keyof Columns;

const FIELDS: Field[] = [
  'listed',
  'available',
  'priceMonthly',
  'priceMonthlyUsd',
  'priceHourly',
  'setup',
  'trafficTb',
  'trafficPrice',
  'recommended',
  'deprecated',
];

const EPSILON = 1e-6;

const isEqual = (left: null | number, right: null | number) =>
  left === null || right === null
    ? left === right
    : Math.abs(left - right) < EPSILON;

const keyOf = (productId: string, location: string) =>
  `${productId}@${location}`;

const toProductRow = (
  product: ParsedProduct,
  old: ProductRow | undefined,
  now: number,
): ProductRow => ({
  firstSeen: old?.firstSeen ?? now,
  id: product.id,
  kind: product.kind,
  name: product.name,
  retiredAt: product.offers.length === 0 ? (old?.retiredAt ?? now) : null,
  specs: product.specs,
});

const isProductChanged = (old: ProductRow | undefined, next: ProductRow) =>
  old?.name !== next.name ||
  old.retiredAt !== next.retiredAt ||
  JSON.stringify(old.specs) !== JSON.stringify(next.specs);

const changedFields = (previous: OfferRow | undefined, columns: Columns) =>
  FIELDS.filter((field) =>
    previous === undefined
      ? columns[field] !== null
      : !isEqual(previous[field], columns[field]),
  );

const withdraw = (row: OfferRow, now: number) => {
  const entry = {
    at: now,
    location: row.location,
    newValue: 0,
    oldValue: 1,
    productId: row.productId,
  };

  return {
    log: [
      { ...entry, field: 'listed' },
      ...(row.available === 1 ? [{ ...entry, field: 'available' }] : []),
    ],
    offer: {
      ...row,
      available: row.available === null ? null : 0,
      listed: 0,
      updatedAt: now,
    },
  };
};

// Compares a complete poll with the stored state. Everything missing from the
// poll is treated as withdrawn, so callers must pass a complete list.
export const diffOffers = (
  stored: { offers: OfferRow[]; products: ProductRow[] },
  polled: ParsedProduct[],
  now: number,
) => {
  const log: Array<typeof changes.$inferInsert> = [];
  const changedOffers: OfferRow[] = [];
  const changedProducts: ProductRow[] = [];
  const oldOffers = new Map(
    stored.offers.map((row) => [keyOf(row.productId, row.location), row]),
  );
  const oldProducts = new Map(stored.products.map((row) => [row.id, row]));
  const seen = new Set<string>();

  for (const product of polled) {
    const old = oldProducts.get(product.id);
    const next = toProductRow(product, old, now);

    if (isProductChanged(old, next)) {
      changedProducts.push(next);
    }

    for (const offer of product.offers) {
      const key = keyOf(product.id, offer.location);
      const previous = oldOffers.get(key);
      const columns = toColumns(offer);
      const changed = changedFields(previous, columns);

      seen.add(key);

      if (changed.length === 0) {
        continue;
      }

      changedOffers.push({
        ...columns,
        firstSeen: previous?.firstSeen ?? now,
        location: offer.location,
        productId: product.id,
        updatedAt: now,
      });
      log.push(
        ...changed.map((field) => ({
          at: now,
          field,
          location: offer.location,
          newValue: columns[field],
          oldValue: previous?.[field] ?? null,
          productId: product.id,
        })),
      );
    }
  }

  const polledIds = new Set(polled.map(({ id }) => id));
  const withdrawn = stored.offers
    .filter(
      (row) =>
        row.listed === 1 && !seen.has(keyOf(row.productId, row.location)),
    )
    .map((row) => withdraw(row, now));

  changedOffers.push(...withdrawn.map(({ offer }) => offer));
  log.push(...withdrawn.flatMap((entry) => entry.log));

  for (const row of stored.products) {
    if (row.retiredAt === null && !polledIds.has(row.id)) {
      changedProducts.push({ ...row, retiredAt: now });
    }
  }

  return { log, offers: changedOffers, products: changedProducts };
};
