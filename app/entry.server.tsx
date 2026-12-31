import type { EntryContext } from 'react-router';

import { isbot } from 'isbot';
import { renderToReadableStream } from 'react-dom/server';
import { ServerRouter } from 'react-router';

const handleRequest = async (
  request: Request,
  statusCode: number,
  headers: Headers,
  routerContext: EntryContext,
) => {
  let status = statusCode;
  let isShellRendered = false;

  const body = await renderToReadableStream(
    <ServerRouter
      context={routerContext}
      url={request.url}
    />,
    {
      onError: (error: unknown) => {
        status = 500;

        if (isShellRendered) {
          console.error(error);
        }
      },
      signal: request.signal,
    },
  );

  isShellRendered = true;

  // Crawlers do not wait for streamed content.
  if (isbot(request.headers.get('User-Agent') ?? '')) {
    await body.allReady;
  }

  headers.set('Content-Type', 'text/html; charset=utf-8');

  return new Response(body, { headers, status });
};

export default handleRequest;
