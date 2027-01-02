import type { Page } from '@playwright/test';

import { expect, test } from '@playwright/test';

const SERVER_PAGE = /\/auction\/\d+$/u;
const RAM_FILTER = /ram=128/u;
const MORE_ALIKE = /more like this/u;
const PAGES = [
  '/',
  '/prices',
  '/auction',
  '/auction/market',
  '/auction/timing',
  '/auction/worth',
  '/auction/guide',
  '/cpus',
  '/auction/1000',
  '/cpus/intel-core-i7-8700',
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
  for (const path of [
    '/nothing',
    '/cloud/nothing',
    '/auction/1',
    '/cpus/nothing',
  ]) {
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
  await page.getByRole('button', { name: 'Price settings' }).click();
  await page.getByRole('combobox', { name: 'VAT' }).selectOption('DE');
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
  await open(page, '/auction?group=0');

  const rows = page.getByRole('main').getByRole('table').getByRole('row');

  // One row is the header.
  await expect(rows).toHaveCount(9);

  const toggle = page.getByRole('button', { exact: true, name: 'Filters' });

  // The filters are behind a button on phones only.
  if (await toggle.isVisible()) {
    await toggle.click();
  }

  const sheet = page.getByRole('dialog', { name: 'Filter servers' });
  const filters = (await sheet.isVisible())
    ? sheet
    : page.getByRole('complementary', { name: 'Filters' });
  await filters
    .getByRole('group', { name: 'Memory' })
    .getByRole('button', { name: '128 GB+' })
    .click();
  await expect(rows).toHaveCount(2);
  await expect(page).toHaveURL(RAM_FILTER);
  await expect(
    page.getByRole('link', { name: 'Get this search as a feed' }),
  ).toHaveAttribute('href', RAM_FILTER);
  await filters.getByLabel('Net price up to').fill('10');
  if (await sheet.isVisible()) {
    await sheet.getByRole('button', { name: 'Show 0 servers' }).click();
  }
  await page.getByRole('button', { name: 'Clear all filters' }).click();
  await expect(rows).toHaveCount(9);
});

const DAYS_COMPARED = /on each of the \d+ days/u;

test('a server is judged against its last 30 days', async ({ page }) => {
  await open(page, '/auction/1000');
  await expect(page.getByRole('heading', { name: 'Good price' })).toBeVisible();
  await expect(page.getByText(DAYS_COMPARED)).toBeVisible();
  await open(page, '/auction/2000');
  await expect(
    page.getByRole('heading', { name: 'Too few similar servers to compare' }),
  ).toBeVisible();
});

test('servers that do not fit go dark in the rack', async ({ page }) => {
  await open(page, '/');

  const units = page.locator('main a.unit');
  const dark = page.locator('main a.unit[data-fits="false"]');

  await expect(units).toHaveCount(8);

  const before = await dark.count();

  await page.getByLabel('Memory', { exact: true }).fill('7');
  await expect(page).toHaveURL(RAM_FILTER);
  await expect.poll(() => dark.count()).toBeGreaterThan(before);
  await units.first().click();

  // The first tap on a touch screen only says what the server is.
  if (page.url().includes('ram=128')) {
    await units.first().click();
  }

  await expect(page).toHaveURL(SERVER_PAGE);
});

test('comparison counts the setup fee', async ({ page }) => {
  await open(page, '/compare?months=1&cores=8&ram=64');

  const row = page.getByRole('row').filter({ hasText: 'AX42' });

  await expect(row).toContainText('€220.00');
  await page.getByLabel('Rent it for').fill('4');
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

test('new bargains can be announced without an account', async ({
  context,
  page,
}) => {
  await context.grantPermissions(['notifications']);
  await open(page, '/auction/timing');
  await page
    .getByRole('button', { name: 'Tell me about new bargains' })
    .click();
  await expect(
    page.getByRole('button', { name: 'Stop telling me' }),
  ).toBeVisible();
});

test('the bargain feed is valid', async ({ request }) => {
  const response = await request.get('/feed.xml?type=auction&bargain=1');

  expect(response.status()).toBe(200);
  expect(await response.text()).toContain('<feed');
});

test('a refresh without a connection keeps the page', async ({
  context,
  page,
}) => {
  await page.clock.install();
  await open(page, '/auction');
  await context.setOffline(true);
  await page.clock.runFor(61_000);
  await expect(
    page.getByRole('heading', { name: 'Server auction' }),
  ).toBeVisible();
});

test('identical servers are grouped and can be shown', async ({ page }) => {
  await open(page, '/auction?group=0');

  const rows = page.locator('tbody tr');
  const all = await rows.count();

  await page.getByText('Group identical').click();
  await expect(rows).not.toHaveCount(all);
  await page.getByRole('button', { name: MORE_ALIKE }).first().click();
  await expect(rows).toHaveCount(all);
});

test('alerts take only addresses of browser push services', async ({
  request,
}) => {
  const refused = await request.post('/api/v1/push', {
    data: {
      auth: 'a'.repeat(22),
      endpoint: 'https://example.com/push',
      p256dh: 'b'.repeat(87),
      query: 'bargain=1',
    },
  });
  const removed = await request.delete('/api/v1/push', {
    data: { endpoint: 'https://fcm.googleapis.com/fcm/send/none' },
  });
  const worker = await request.get('/sw.js');

  // Without a key the test server has alerts switched off: 503, not 400.
  expect([400, 503]).toContain(refused.status());
  expect(removed.status()).toBe(200);
  expect(worker.headers()['content-type']).toContain('javascript');
});

test('auction presets retain compatible filters and saved searches survive reload', async ({
  page,
}) => {
  await open(page, '/auction?ram=128&group=0');
  await page.getByRole('button', { name: 'Many cores' }).click();
  await expect(page).toHaveURL((url) => url.searchParams.get('cores') === '12');
  const params = new URL(page.url()).searchParams;
  expect(params.get('group')).toBe('0');
  expect(params.get('ram')).toBe('128');
  await page.getByRole('button', { exact: true, name: 'Save search' }).click();
  await page.reload();
  await page.getByText('Saved searches (1)').click();
  await expect(page.getByRole('link', { name: '128 GB memory' })).toBeVisible();
  await page.getByRole('button', { name: 'Remove 128 GB' }).click();
  await expect(page).not.toHaveURL(RAM_FILTER);
});

test('a selection is shareable and independent of filters', async ({
  page,
}) => {
  await open(page, '/auction');
  await page.getByLabel('Compare server 1000').click();
  await expect(page.getByLabel('Compare server 1000')).toBeChecked();
  await page.getByLabel('Compare server 2000').click();
  await expect(page.getByLabel('Compare server 2000')).toBeChecked();
  await page.reload();
  await page.getByRole('button', { name: 'Compare (2)' }).click();
  await expect(
    page.getByRole('heading', { name: 'Compare servers · 2' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Remove server 1000' }).click();
  await expect(page.getByLabel('Compare server 1000')).not.toBeChecked();
});

test('comparison recovers when all kinds are excluded', async ({ page }) => {
  await open(page, '/compare?without=Auction,Cloud,Dedicated');
  await expect(page.getByText('Choose a server type')).toBeVisible();
  await page.getByRole('button', { name: 'Include all types' }).click();
  await expect(page.getByRole('table')).toBeVisible();
});

test('small screens keep the sort and active navigation visible', async ({
  page,
}) => {
  await page.setViewportSize({ height: 720, width: 320 });
  await open(page, '/auction');
  await expect(page.getByRole('combobox', { name: 'Sort' })).toBeInViewport({
    ratio: 1,
  });
  await open(page, '/cpus');
  await expect(
    page.getByRole('navigation', { name: 'Auction' }).getByText('CPUs'),
  ).toBeInViewport({ ratio: 1 });
});

test('home and dedicated estimates follow rental duration', async ({
  page,
}) => {
  await open(page, '/?cores=8&ram=64&months=1');
  await expect(page.locator('h1')).toContainText('€220.00');
  await page.getByLabel('Rent it for').fill('4');
  await expect(page.locator('h1')).toContainText('€110.00');
  await open(page, '/dedicated');
  await page.getByLabel('Rent it for').selectOption('1');
  await expect(page.getByRole('table')).toContainText('€220.00');
});

test('CPU search and stock cells lead to the relevant data', async ({
  page,
}) => {
  await open(page, '/cpus');
  await page.getByRole('searchbox').fill('8700');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await open(page, '/cloud');
  await page
    .getByRole('link', { name: 'CX23 in Falkenstein, in stock' })
    .click();
  const selected = page.locator('tr[aria-current="location"]');
  await expect(selected).toContainText('Falkenstein');
  await expect(selected).toBeInViewport();
});
