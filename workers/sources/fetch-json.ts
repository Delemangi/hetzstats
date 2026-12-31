import type { z } from 'zod';

const TIMEOUT_MS = 20_000;
const USER_AGENT = 'hetzstats.com price tracker (+https://hetzstats.com/about)';

// Fetches and validates JSON. Also returns the raw text for the archive.
export const fetchJson = async <T>(
  url: string,
  schema: z.ZodType<T>,
  token?: string,
): Promise<{ data: T; raw: string }> => {
  const response = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': USER_AGENT,
      ...(token !== undefined && { Authorization: `Bearer ${token}` }),
    },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`${new URL(url).pathname} answered ${response.status}`);
  }

  const raw = await response.text();

  return { data: schema.parse(JSON.parse(raw)), raw };
};
