# Hetzstats

Tracks what Hetzner charges for cloud, dedicated and auction servers, what it charged before, what is in stock, and whether a price is good. Live at [hetzstats.com](https://hetzstats.com). No accounts, no cookies.

Not affiliated with Hetzner Online GmbH.

## What it records

| Source | Every | Contents |
| --- | --- | --- |
| Hetzner Cloud API, server types | 1 min | Price, stock and included traffic per location |
| Server auction feed | 2 min | Every server on offer, its price drops and when it left |
| Dedicated server feed | 15 min | Monthly price in EUR and USD, setup fee, locations |
| Hetzner Cloud API, pricing | 60 min | IPv4, volumes, snapshots, load balancers |
| Hetzner price API | daily | VAT rates |

Only changes are stored, in D1. A compressed copy of each raw response goes to R2 at most once an hour, so past data can be parsed again. If a source returns far fewer items than before, the poll is rejected, because a broken feed must not look like a sell-out.

All prices are stored net and without an IPv4 address. VAT and IPv4 are applied in the browser.

## How the price guidance works

A server is first compared with the lowest price of its exact configuration on each of the last 30 days it was on offer, when at least seven such days exist and another server like it was in the market. Otherwise it is compared with similar servers from the last 30 days: the same CPU, RAM and drive type, then the same CPU and RAM, and last any CPU with the same number of cores. The first group with at least six servers is used. Listings that were gone within the hour are left out.

- **Usual price**: the median. Among similar servers, once six have left the auction, only their last prices count.
- **Good price**: in the cheapest quarter and at least 5% below the median, or 15% below the median wherever it falls.
- **Above usual**: more than 5% over the median.
- **Bargain**: at least 15% cheaper than the cheapest comparable server on offer, and not above its usual price.

Leaving the auction usually means a server was rented, but Hetzner can also withdraw one. The feed does not say which.

## Structure

Everything runs in one Cloudflare Worker: a cron trigger collects, and React Router renders the pages, the JSON API and the Atom feeds.

```text
app/              pages, components and shared logic
workers/sources/  one parser per Hetzner feed, validated with Zod
workers/jobs/     comparing, storing and source health
workers/queries/  database reads for pages and the API
drizzle/          D1 migrations
tests/            unit and browser tests
```

## Development

Needs Node.js 24 or newer.

```sh
npm install
cp .dev.vars.example .dev.vars   # add a read-only Hetzner Cloud token
npm run dev
```

Fill the local database by running the collector once (midnight UTC is when every source is due):

```sh
curl "http://localhost:5173/cdn-cgi/local/scheduled?format=json&time=1798761600000"
```

```sh
npm run check      # types
npm run lint
npm test           # unit tests
npm run test:e2e   # browser tests on invented data in a separate database
```

## Deployment

`npm run deploy` builds, applies D1 migrations and deploys. It needs `npx cf auth login`, or `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. The Worker needs two secrets. `HCLOUD_TOKEN` should be a token with read permission from an empty Hetzner Cloud project. `VAPID_KEY` signs the browser notifications: a P-256 private key as JSON with the fields `d`, `x` and `y`. Without it the site works and alerts fall back to an open tab.
