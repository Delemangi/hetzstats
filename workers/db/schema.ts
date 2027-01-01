import {
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core';

import type { ProductSpecs } from '../sources/types.ts';

// All timestamps are Unix seconds. All prices are net EUR per month unless the
// column says otherwise, and never include the primary IPv4 address.

export const products = sqliteTable('products', {
  firstSeen: integer('first_seen').notNull(),
  id: text('id').primaryKey(),
  kind: text('kind', { enum: ['addon', 'cloud', 'dedicated'] }).notNull(),
  name: text('name').notNull(),
  retiredAt: integer('retired_at'),
  specs: text('specs', { mode: 'json' }).$type<ProductSpecs>().notNull(),
});

// Current state of every product in every location it is sold in.
export const offers = sqliteTable(
  'offers',
  {
    // 1 = can be ordered now, 0 = cannot, null = the source does not say.
    available: integer('available'),
    deprecated: integer('deprecated').notNull().default(0),
    firstSeen: integer('first_seen').notNull(),
    listed: integer('listed').notNull().default(1),
    location: text('location').notNull(),
    priceHourly: real('price_hourly'),
    priceMonthly: real('price_monthly'),
    priceMonthlyUsd: real('price_monthly_usd'),
    productId: text('product_id').notNull(),
    recommended: integer('recommended').notNull().default(0),
    setup: real('setup').notNull().default(0),
    trafficPrice: real('traffic_price'),
    trafficTb: real('traffic_tb'),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.productId, table.location] })],
);

// Append-only log. The first row of a field has a null `oldValue`.
export const changes = sqliteTable(
  'changes',
  {
    at: integer('at').notNull(),
    field: text('field').notNull(),
    id: integer('id').primaryKey({ autoIncrement: true }),
    location: text('location').notNull(),
    newValue: real('new_value'),
    oldValue: real('old_value'),
    productId: text('product_id').notNull(),
  },
  (table) => [
    index('changes_product_idx').on(table.productId, table.field, table.at),
    index('changes_at_idx').on(table.at),
  ],
);

export const auctionServers = sqliteTable(
  'auction_servers',
  {
    bandwidth: integer('bandwidth').notNull(),
    configKey: text('config_key').notNull(),
    cpu: text('cpu').notNull(),
    cpuCount: integer('cpu_count').notNull(),
    cpuSlug: text('cpu_slug').notNull(),
    datacenter: text('datacenter').notNull(),
    drops: integer('drops').notNull().default(0),
    ecc: integer('ecc').notNull(),
    firstPrice: real('first_price').notNull(),
    firstSeen: integer('first_seen').notNull(),
    fixed: integer('fixed').notNull(),
    gpu: text('gpu'),
    hdd: text('hdd', { mode: 'json' }).$type<number[]>().notNull(),
    hddGb: integer('hdd_gb').notNull(),
    id: integer('id').primaryKey(),
    inic: integer('inic').notNull(),
    ipv4Price: real('ipv4_price').notNull(),
    leftAt: integer('left_at'),
    location: text('location').notNull(),
    missingSince: integer('missing_since'),
    nextDropAt: integer('next_drop_at'),
    nvme: text('nvme', { mode: 'json' }).$type<number[]>().notNull(),
    nvmeGb: integer('nvme_gb').notNull(),
    price: real('price').notNull(),
    priceSince: integer('price_since').notNull(),
    priceUsd: real('price_usd').notNull(),
    ramGb: integer('ram_gb').notNull(),
    sata: text('sata', { mode: 'json' }).$type<number[]>().notNull(),
    sataGb: integer('sata_gb').notNull(),
    setup: real('setup').notNull(),
  },
  (table) => [
    index('auction_left_idx').on(table.leftAt),
    index('auction_cpu_idx').on(table.cpuSlug, table.leftAt),
    index('auction_first_seen_idx').on(table.firstSeen),
  ],
);

export const auctionPrices = sqliteTable(
  'auction_prices',
  {
    at: integer('at').notNull(),
    price: real('price').notNull(),
    serverId: integer('server_id').notNull(),
  },
  (table) => [primaryKey({ columns: [table.serverId, table.at] })],
);

// The lowest price of each configuration on each day (UTC).
export const auctionDaily = sqliteTable(
  'auction_daily',
  {
    configKey: text('config_key').notNull(),
    count: integer('count').notNull(),
    day: integer('day').notNull(),
    lowest: real('lowest').notNull(),
  },
  (table) => [primaryKey({ columns: [table.configKey, table.day] })],
);

// Hourly market aggregates, one row per slice such as `cpu` / `amd-epyc-7502p`.
export const auctionStats = sqliteTable(
  'auction_stats',
  {
    count: integer('count').notNull(),
    dimension: text('dimension').notNull(),
    hour: integer('hour').notNull(),
    key: text('key').notNull(),
    max: real('max').notNull(),
    median: real('median').notNull(),
    min: real('min').notNull(),
    p25: real('p25').notNull(),
    p75: real('p75').notNull(),
    perRamGb: real('per_ram_gb').notNull(),
    perStorageTb: real('per_storage_tb'),
  },
  (table) => [
    primaryKey({ columns: [table.dimension, table.key, table.hour] }),
  ],
);

// One row per browser and search that asked to be told about new servers.
// The address and keys come from the browser and identify nobody.
export const pushAlerts = sqliteTable(
  'push_alerts',
  {
    auth: text('auth').notNull(),
    createdAt: integer('created_at').notNull(),
    endpoint: text('endpoint').notNull(),
    p256dh: text('p256dh').notNull(),
    // The auction filter as a query string, `bargain=1` for example.
    query: text('query').notNull(),
  },
  (table) => [primaryKey({ columns: [table.endpoint, table.query] })],
);

export const sources = sqliteTable('sources', {
  failures: integer('failures').notNull().default(0),
  items: integer('items').notNull().default(0),
  lastError: text('last_error'),
  lastErrorAt: integer('last_error_at'),
  lastOkAt: integer('last_ok_at'),
  name: text('name').primaryKey(),
  // Consecutive polls that returned far fewer items than before.
  shrinks: integer('shrinks').notNull().default(0),
});

// Periods in which a source could not be read, so charts can show a gap.
export const sourceGaps = sqliteTable(
  'source_gaps',
  {
    from: integer('from').notNull(),
    source: text('source').notNull(),
    to: integer('to').notNull(),
  },
  (table) => [primaryKey({ columns: [table.source, table.from] })],
);

export const taxRates = sqliteTable('tax_rates', {
  code: text('code').primaryKey(),
  country: text('country').notNull(),
  rate: real('rate').notNull(),
});
