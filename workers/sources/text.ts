const TRADEMARKS = /[®™]/gu;
const WHITESPACE = /\s+/gu;
const NON_SLUG = /[^a-z0-9]+/gu;
const EDGE_DASHES = /^-|-$/gu;
const XEON = /\bXEON\b/u;

// Hetzner spells the same CPU in several ways, e.g. `Intel XEON E-2176G`.
export const cleanName = (name: string) =>
  name
    .replaceAll(TRADEMARKS, '')
    .replace(XEON, 'Xeon')
    .replaceAll(WHITESPACE, ' ')
    .trim();

export const slugify = (name: string) =>
  name.toLowerCase().replaceAll(NON_SLUG, '-').replaceAll(EDGE_DASHES, '');
