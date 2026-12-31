// JSON that any website may read, cached at the edge for a minute.
export const apiResponse = (body: unknown, status = 200) =>
  Response.json(body, {
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Cache-Control':
        status === 200 ? 'public, max-age=60, s-maxage=60' : 'no-store',
    },
    status,
  });
