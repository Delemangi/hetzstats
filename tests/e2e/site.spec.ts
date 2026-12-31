import type { Page } from '@playwright/test';

import { expect, test } from '@playwright/test';

const RAM_FILTER = /ram=128/u;
const PAGES = [
  '/',
  '/prices',
  '/auction',
  '/auction/market',
  '/auction/1000',
  '/cloud',
  '/cloud/cx23',
  '/dedicated',
  '/dedicated/ax42',
  '/extras',
  '/compare',
  '/changes',
  '/api',
  '/about',
];

// Controls only work after React has taken over the page.
const open = async (page: Page, path: string) => {
  await page.goto(path);
  await page.waitForFunction(() =>
    Object.keys(document.querySelector('select') ?? {}).some((key) =>
      key.startsWith('__react'),
    ),
  );
};

for (const path of PAGES) {
  test(`${path} renders without errors or sideways scrolling`, async ({
    page,
  }) => {
    const errors: string[] = [];

    page.on('pageerror', (error) => {
      errors.push(error.message);
    });
    page.on('console', (message) => {
      if (message.type() === 'error') {
        errors.push(message.text());
      }
    });
    await open(page, path);

    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      ),
    ).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });
}

test('unknown pages and servers return 404', async ({ page }) => {
  for (const path of ['/nothing', '/cloud/nothing', '/auction/1']) {
    const response = await page.goto(path);

    expect(response?.status()).toBe(404);
  }

  await expect(
    page.getByRole('heading', { name: 'This page does not exist' }),
  ).toBeVisible();
});

test('VAT and IPv4 change prices and are remembered', async ({ page }) => {
  await open(page, '/dedicated/ax42');

  const summary = page.locator('main header');

  await expect(summary).toContainText('€100.00');
  await page.getByLabel('VAT').selectOption('DE');
  await expect(summary).toContainText('€119.00');
  await expect(summary).toContainText('€142.80');
  await page.getByLabel('Include IPv4 address').check();
  await expect(summary).toContainText('€121.02');
  await page.reload();
  await expect(summary).toContainText('€121.02');
});

test('auction filters narrow the list and stay in the address', async ({
  page,
}) => {
  await open(page, '/auction');
  await expect(page.getByText('8 of 8 servers')).toBeVisible();
  await page.getByLabel('RAM at least').selectOption('128');
  await expect(page.getByText('1 of 8 servers')).toBeVisible();
  await expect(page).toHaveURL(RAM_FILTER);
  await expect(
    page.getByRole('link', { name: 'Get this search as a feed' }),
  ).toHaveAttribute('href', RAM_FILTER);
  await page.getByLabel('Net price up to').fill('10');
  await page.getByRole('button', { name: 'Clear all filters' }).click();
  await expect(page.getByText('8 of 8 servers')).toBeVisible();
});

test('a server is judged against similar ones', async ({ page }) => {
  await open(page, '/auction/1000');
  await expect(page.getByRole('heading', { name: 'Good price' })).toBeVisible();
  await expect(page.getByText('Compared with 6 servers')).toBeVisible();
  await open(page, '/auction/2000');
  await expect(
    page.getByRole('heading', { name: 'Too few similar servers to compare' }),
  ).toBeVisible();
});

test('comparison counts the setup fee', async ({ page }) => {
  await open(page, '/compare?months=1&cores=8&ram=64');

  const row = page.getByRole('row').filter({ hasText: 'AX42' });

  await expect(row).toContainText('€220.00');
  await page.getByLabel('Months').fill('12');
  await expect(row).toContainText('€1,320.00');
});

test('price changes appear in the log, the API and the feed', async ({
  page,
  request,
}) => {
  await open(page, '/changes');
  await expect(page.getByText('Monthly price €5.00 to €6.00')).toBeVisible();

  const api = await request.get('/api/v1/changes');

  expect(api.headers()['access-control-allow-origin']).toBe('*');
  expect(await api.text()).toContain('"newValue":6');

  const feed = await request.get('/feed.xml?kind=cloud');

  expect(feed.headers()['content-type']).toContain('application/atom+xml');
  expect(await feed.text()).toContain('CX23: Monthly price €5.00 to €6.00');
});
