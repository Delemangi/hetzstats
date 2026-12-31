import { isNull } from 'drizzle-orm';

import { products } from '~/db/schema.ts';
import { databaseOf } from '~/queries/shared.ts';

import type { Route } from './+types/sitemap';

const PAGES = [
  '/',
  '/prices',
  '/auction',
  '/auction/market',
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
  const rows = await databaseOf(context)
    .select({ id: products.id, kind: products.kind })
    .from(products)
    .where(isNull(products.retiredAt));
  const paths = [
    ...PAGES,
    ...rows
      .filter(({ kind }) => kind !== 'addon')
      .map(({ id }) => `/${id.replace(':', '/')}`),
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
