import { createRequestHandler, RouterContextProvider } from 'react-router';

import { cloudflareContext } from './context.ts';
import { collect } from './jobs/collect.ts';

const CACHE_SECONDS = 60;

// The DOM types hide the default cache that Workers provide.
const edgeCache = (caches as unknown as { default: Cache }).default;

const requestHandler = createRequestHandler(
  // eslint-disable-next-line import-x/no-unresolved -- provided by the Vite plugin
  () => import('virtual:react-router/server-build'),
  import.meta.env.MODE,
);

const render = (request: Request, env: Env, context: ExecutionContext) => {
  const provider = new RouterContextProvider();

  provider.set(cloudflareContext, { ctx: context, env });

  return requestHandler(request, provider);
};

const SECURITY_HEADERS = {
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Strict-Transport-Security': 'max-age=31536000',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
};

export default {
  async fetch(request, env, context) {
    const url = new URL(request.url);

    const isInsecure = import.meta.env.PROD && url.protocol === 'http:';

    if (isInsecure || url.hostname.startsWith('www.')) {
      url.hostname = url.hostname.replace('www.', '');
      url.protocol = isInsecure ? 'https:' : url.protocol;

      return Response.redirect(url.href, 301);
    }

    // Nothing here depends on the visitor, so every GET can be shared.
    const isCacheable = request.method === 'GET' && import.meta.env.PROD;
    const cacheKey = new Request(url.href);

    if (isCacheable) {
      const hit = await edgeCache.match(cacheKey);

      if (hit !== undefined) {
        return hit;
      }
    }

    const rendered = await render(request, env, context);
    const response = new Response(rendered.body, rendered);

    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      response.headers.set(name, value);
    }

    if (isCacheable && response.status === 200) {
      if (!response.headers.has('Cache-Control')) {
        response.headers.set(
          'Cache-Control',
          `public, max-age=0, s-maxage=${CACHE_SECONDS}`,
        );
      }

      context.waitUntil(edgeCache.put(cacheKey, response.clone()));
    }

    return response;
  },

  async scheduled(controller, env) {
    await collect(env, controller.scheduledTime);
  },
} satisfies ExportedHandler<Env>;
