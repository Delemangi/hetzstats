import type { RouteConfig } from '@react-router/dev/routes';

import { index, layout, route } from '@react-router/dev/routes';

export default [
  layout('routes/layout.tsx', [
    index('routes/home.tsx'),
    route('cloud', 'routes/cloud.tsx'),
    route('cloud/:name', 'routes/cloud-type.tsx'),
    route('dedicated', 'routes/dedicated.tsx'),
    route('dedicated/:name', 'routes/dedicated-model.tsx'),
    route('extras', 'routes/extras.tsx'),
    route('auction', 'routes/auction.tsx'),
    route('auction/market', 'routes/auction-market.tsx'),
    route('auction/timing', 'routes/auction-timing.tsx'),
    route('auction/:id', 'routes/auction-server.tsx'),
    route('prices', 'routes/prices.tsx'),
    route('auction/worth', 'routes/auction-worth.tsx'),
    route('auction/guide', 'routes/auction-guide.tsx'),
    route('cpus', 'routes/cpus.tsx'),
    route('cpus/:slug', 'routes/cpu.tsx'),
    route('compare', 'routes/compare.tsx'),
    route('changes', 'routes/changes.tsx'),
    route('api', 'routes/api-docs.tsx'),
    route('about', 'routes/about.tsx'),
    route('*', 'routes/not-found.tsx'),
  ]),
  route('api/v1/push', 'routes/api/push.ts'),
  route('api/v1/expect', 'routes/api/expect.ts'),
  route('api/v1/:resource', 'routes/api/resource.ts'),
  route('api/v1/auction/:id', 'routes/api/auction-server.ts'),
  route('api/v1/products/:kind/:name', 'routes/api/product.ts'),
  route('feed.xml', 'routes/feed.ts'),
  route('sitemap.xml', 'routes/sitemap.ts'),
] satisfies RouteConfig;
