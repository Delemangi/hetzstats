import { describe, expect, test } from 'vitest';

import { canonicalOf, structuredData } from '../../app/lib/seo.ts';

describe('what search engines are told', () => {
  test('a page has one address, whatever its filters', () => {
    expect(canonicalOf('/')).toBe('https://hetzstats.com/');
    expect(canonicalOf('/auction')).toBe('https://hetzstats.com/auction');
    expect(canonicalOf('/auction/')).toBe('https://hetzstats.com/auction');
  });

  test('the front page is the website', () => {
    expect(structuredData('/')).toMatchObject({
      '@type': 'WebSite',
      url: 'https://hetzstats.com/',
    });
  });

  test('a product page says where it sits', () => {
    expect(structuredData('/cloud/cx23')).toMatchObject({
      '@type': 'BreadcrumbList',
      itemListElement: [
        { item: 'https://hetzstats.com/', position: 1 },
        { item: 'https://hetzstats.com/cloud', position: 2 },
        { item: 'https://hetzstats.com/cloud/cx23', name: 'CX23', position: 3 },
      ],
    });
    expect(structuredData('/cpus/intel-core-i7-8700')).toMatchObject({
      itemListElement: [{}, {}, { name: 'intel core i7 8700' }],
    });
  });

  test('other pages say nothing extra', () => {
    expect(structuredData('/auction')).toBeNull();
    expect(structuredData('/auction/123')).toBeNull();
    expect(structuredData('/cloud')).toBeNull();
  });
});
