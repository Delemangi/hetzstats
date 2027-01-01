export const SITE = 'https://hetzstats.com';

const SECTIONS: Record<string, string> = {
  cloud: 'Hetzner Cloud servers',
  cpus: 'Hetzner auction CPUs',
  dedicated: 'Hetzner dedicated servers',
};

// The address search engines should file a page under: no filters, no
// trailing slash.
export const canonicalOf = (pathname: string) =>
  `${SITE}/${pathname.split('/').filter(Boolean).join('/')}`;

const WEBSITE = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  description:
    'Prices, stock and auction history of Hetzner cloud, dedicated and auction servers.',
  name: 'Hetzstats',
  url: `${SITE}/`,
};

const crumb = (position: number, name: string, path: string) => ({
  '@type': 'ListItem',
  item: `${SITE}${path}`,
  name,
  position,
});

// What a page is, in the vocabulary search engines read: the site itself on
// the front page, and the way down to it on a page about one product.
export const structuredData = (pathname: string) => {
  if (pathname === '/') {
    return WEBSITE;
  }

  const [section, name, ...rest] = pathname.split('/').filter(Boolean);
  const title = section === undefined ? undefined : SECTIONS[section];

  if (title === undefined || name === undefined || rest.length > 0) {
    return null;
  }

  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      crumb(1, 'Hetzstats', '/'),
      crumb(2, title, `/${section}`),
      crumb(
        3,
        section === 'cpus' ? name.replaceAll('-', ' ') : name.toUpperCase(),
        `/${section}/${name}`,
      ),
    ],
  };
};
