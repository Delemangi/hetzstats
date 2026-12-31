import { isNull } from 'drizzle-orm';

import { auctionServers, products } from '~/db/schema.ts';
import { databaseOf } from '~/queries/shared.ts';

import type { Route } from './+types/sitemap';

const PAGES = [
  '/',
  '/prices',
  '/auction',
  '/auction/market',
  '/auction/timing',
  '/auction/worth',
  '/auction/guide',
  '/cpus',
  '/cloud',
  '/dedicated',
  '/compare',
  '/changes',
  '/extras',
  '/api',
  '/about',
];

export const loader = async ({ context, request }: Route.LoaderArgs) => {
  const { origin } = new URL(request.url);
  const database = databaseOf(context);
  const [rows, cpus] = await Promise.all([
    database
      .select({ id: products.id, kind: products.kind })
      .from(products)
      .where(isNull(products.retiredAt)),
    database
      .selectDistinct({ slug: auctionServers.cpuSlug })
      .from(auctionServers)
      .where(isNull(auctionServers.leftAt)),
  ]);
  const paths = [
    ...PAGES,
    ...rows
      .filter(({ kind }) => kind !== 'addon')
      .map(({ id }) => `/${id.replace(':', '/')}`),
    ...cpus.map(({ slug }) => `/cpus/${slug}`),
  ];

  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.map((path) => `  <url><loc>${origin}${path}</loc></url>`).join('\n')}
</urlset>
`,
    { headers: { 'Content-Type': 'application/xml; charset=utf-8' } },
  );
};
