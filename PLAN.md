# Hetzner tracker: research and plan

> Written before the build. The site is now called Hetzstats, and [README.md](README.md) describes what exists. Where the two differ, the README is right: configuration is in `cloudflare.config.ts` instead of `wrangler.jsonc`, and the framework is React Router 8.

Researched on 2026-12-31. Figures marked "observed" were read from the live endpoints that day.

## 1. The market is not empty

| Site | Covers | Does not cover |
|---|---|---|
| [Server Radar](https://radar.iodev.org) (AGPL-3.0, 423 stars, active, also on Cloudflare) | Auction search and price history, best deals, cloud stock per location with history, alerts, MCP server, open dataset. Browsing needs no login, alerts do. | Its [architecture doc](https://github.com/elsbrock/hetzner-radar/blob/HEAD/docs/specs/v2-architecture.md) states "cloud prices have no history". Statistics exclude standard servers. |
| [CloudTally](https://cloudtally.eu/hetzner-cloud-prices) | Tables of cloud prices before and after each 2026 change | Charts, dedicated servers, auctions, stock. US and Singapore CX/CAX tables are empty. |
| [TrackVPS](https://trackvps.com/hetzner-cloud-pricing) | Current cloud prices, one previous price, point-in-time stock | Longer history, US and Singapore, dedicated servers |
| [Spare Cores](https://sparecores.com/server/hcloud/cax21) | Benchmarks and specs across many clouds | Hetzner price history, as far as we could see |

An auction tracker alone would duplicate Server Radar. What we did not find anywhere is **one dated price record for everything Hetzner sells**: cloud, dedicated, setup fees, auction and add-ons, per location.

Demand is real: Hetzner changed prices repeatedly in 2026, most recently at scale on 15 June, and its docs page for that adjustment now returns 404. The old prices are disappearing from the official site.

## 2. Positioning

> What does Hetzner cost, what did it cost before, and can I get it right now?

1. **Lead with price history and a change log** across the whole catalogue.
2. **Include auctions and cloud stock**, because buyers compare them, but do not try to beat Server Radar on search depth at launch.
3. **No accounts at all.** Notifications are RSS/Atom feeds for any page or filter, so we store no email addresses.
4. **Open data**: documented JSON API and downloads.

## 3. Available data

| Source | Auth | Contents | Freshness |
|---|---|---|---|
| `www.hetzner.com/_resources/app/data/app/live_data_sb.json` | None | Every auction server: ID, CPU, RAM, disks, datacenter, EUR/USD, IPv4 price, next price drop | About 1 min |
| `.../app/live_data_en_EUR.json` and `_USD.json` | None | Standard dedicated servers: specs, price, setup fee, locations, `instantAvailable` | About 1 min |
| [`website-price-api.hetzner.com/api/v1`](https://website-price-api.hetzner.com/llms.txt) | None | Official net prices per product and location, categories, VAT rates | Cached for minutes |
| `api.hetzner.cloud/v1/server_types` | Token | Cloud specs, price per location, `available`, `recommended`, `deprecation` | Live, 3,600 requests/hour |
| `api.hetzner.cloud/v1/pricing` | Token | Volumes, IPs, load balancers, backups, images | Live |
| `.../bench/cloud_data.json` | None | EUR and USD for CCX and CPX only, no CX or CAX | Last changed 7 Dec |

The price API's `robots.txt` says crawlers "are welcome". We found no scraping or republishing clause in Hetzner's terms or system policies, though part of the terms was only read as a summary.

**Observed**

- 125 auction servers, 85 to 1,173 EUR/month without IPv4: 82 in FSN, 40 in HEL, 3 in NBG.
- 15 standard dedicated models, 99 to 3,599 EUR/month. Setup fees are about half a month's price on most, and a full month on the GPU models.
- Location matters inside the EU: CCX13 is 36.49 EUR in Helsinki and 42.99 EUR in Nuremberg.

**Traps**

- `GET /v1/datacenters` was removed on 1 Oct 2026. Older examples that use it for availability are obsolete.
- Cloud `available` is an indicator, not a guarantee. The UI must say so.
- A server leaving the auction may have been sold or withdrawn. We say "left the auction", never "sold".
- The dedicated feed includes IPv4 in the price, the auction feed does not. Everything is stored net, without IPv4, with the IPv4 price separate.
- The price API carries no product names, asks clients not to enumerate IDs, and its categories appear to include retired products. We only query IDs that the dedicated feed gives us (`productKey`).
- `active: true` in the price API is not stock: it lists AX42 in NBG1, which the dedicated feed does not offer.
- All 15 dedicated models are `instantAvailable: true` today, so that flag's behaviour is unproven. We record it from day one and give it UI once it has changed at least once.

## 4. What to track

| Data | Poll | Stored |
|---|---|---|
| Auction servers | 2 min | First seen, last seen, every price step |
| Cloud stock per type and location | 1 min | State changes only |
| Cloud prices per type and location | 1 min (same response) | Changes only |
| Dedicated price, setup fee, locations, instant flag | 15 min | Changes only |
| Add-ons (IPv4, volumes, load balancers, backups) | 1 hour | Changes only |
| VAT rates | 1 day | Latest |

Every poll records success or failure. Gaps are drawn as gaps, so an outage on our side never looks like stable prices or missing stock.

Storage Box, Object Storage, web hosting, domains and the Inference API come later: their prices are public, but mapping them to names needs per-product work.

## 5. What to show

| Page | Content |
|---|---|
| `/` | Latest price changes, what is sold out now, cheapest auction server, auction size and trend |
| `/changes` | Dated log of every price, setup fee, stock and line-up change, filterable, with RSS |
| `/cloud` | Type by location matrix with price and stock |
| `/cloud/:type` | Price history per location, stock timeline, share of time in stock over 7/30/90 days, specs |
| `/dedicated`, `/dedicated/:model` | Price and setup fee history, locations |
| `/auction` | Filterable list with next drop time, EUR per GB RAM and per TB, shareable filter URLs, RSS per filter |
| `/auction/:id` | Price steps, similar servers, kept after it leaves the auction |
| `/auction/stats` | Supply, median and lowest price by CPU, RAM and disk type, time listed |
| `/compare` | **True cost over N months**: cloud, dedicated and auction side by side, including setup fee and IPv4 |
| `/api`, `/about` | API docs and downloads; method, caveats, "not affiliated with Hetzner" |

`/compare` is the second differentiator: with setup fees this high, the cheapest monthly price is often not the cheapest server for a short rental.

Global controls, kept in the URL and local storage: currency, VAT country, IPv4 on/off, monthly/hourly. No tracking cookies.

## 6. Architecture

```
Cron Triggers --> collector --> D1 (current state + change events)
                      |-------> R2 (raw snapshots, for reprocessing)
Visitors --> edge cache --> SSR pages, /api/v1, RSS --> D1
```

**One Worker, not Pages.** Cloudflare now says to start new full-stack sites on Workers, static asset requests are free, and one Worker can serve the site and run the crons.

- **D1** holds everything queryable. Storing changes instead of samples keeps it small.
- **R2** gets the raw feed hourly and whenever the catalogue changes. If a parser was wrong, history can be rebuilt.
- **No KV, Queues or Durable Objects** at launch. Edge caching covers read load.
- Each source is its own job: one failing feed does not stop the others. A response that fails validation or is suspiciously empty is rejected, not recorded as "everything sold out".

**Tables:** `products`, `offers` (product, location, current price, setup, stock), `offer_events`, `auction_servers`, `auction_prices`, `auction_daily`, `poll_runs`.

**Cost:** it should stay within the $5 plan. The crons above add up to about 70,000 invocations a month against 10 million included requests. D1 includes 50 million row writes and 5 GB, R2 includes 10 GB. The variable is traffic, which is why caching is there from the start.

## 7. Stack

| Area | Choice | Why |
|---|---|---|
| Language | TypeScript, npm | Your default |
| Web | React 19, React Router 7 in framework mode, Vite | `learnify` already uses React Router 7. SSR matters because these pages should be found through search. |
| Styling | Tailwind 4, shadcn-style components | Same as `learnify` |
| Database | Drizzle on D1 | Drizzle is used in `nexus-discord-bot` |
| Validation | Zod on every upstream response | The website feeds are undocumented and can change |
| Charts | Server-rendered SVG step charts | Prices move in steps; works without JavaScript |
| Lint | `eslint-config-imperium` | Yours |
| Tests | Vitest with recorded feeds, Playwright | Same as your repos |

**Reused from `Delemangi/.github`:** `eslint`, `tsc`, `test-build`, `playwright`, `dependabot`, plus `.sonarcloud.properties`, `.editorconfig`, `.gitattributes`.

**New:** a reusable `cloudflare-workers.yaml` that applies D1 migrations and runs `wrangler deploy`. The existing `cloudflare-pages.yaml` only does `pages deploy`.

**Licence:** MIT like your other repos, which means **no code copied from Server Radar** (AGPL).

## 8. Order of work

History cannot be collected retroactively, so the collector ships first.

1. **Collector.** Scaffold, CI, schema, all jobs in section 4, R2 archive, a `/health` page showing the age of each source. Deploy and let it run.
2. **Prices and stock.** `/`, `/cloud`, `/dedicated`, `/changes`, RSS. This is the public launch.
3. **Auction.** List, filters, detail pages, statistics, RSS per filter.
4. **Compare and API.** `/compare`, `/api/v1`, downloads.
5. **Later.** Storage and other products, browser push without accounts, an MCP server.

**Backfill**

- Enter the 2026 price changes by hand from Hetzner's announcements, each with a source link and marked as backfilled.
- Try the Wayback Machine for older feed copies. It rate-limited us (HTTP 429) during research, so coverage is unknown.
- Do not import Server Radar's dataset. Its terms forbid offering it as a feed of your own, which our API would do. Asking the author is an option.

## 9. Risks

| Risk | Response |
|---|---|
| Server Radar adds cloud price history | Start collecting now, and be broader: setup fees, dedicated, add-ons, true cost |
| Hetzner changes or blocks the website feeds | Validation, alerts to us, raw archive, official APIs where they exist |
| Site looks empty at launch | Backfilled 2026 changes give the price charts content on day one |
| Trademark | Clear "not affiliated" notice, no Hetzner logo, preferably no "Hetzner" in the domain |

## 10. Needed from you

1. **Go or no-go**, knowing Server Radar exists.
2. **Name and domain.** The repo can stay `hetzner-stats` meanwhile.
3. **A Hetzner Cloud API token** with Read permission, from a new empty project, stored as a Worker secret. Without it there is no cloud stock and no complete cloud pricing.
4. **GitHub repo** plus `CLOUDFLARE_API_TOKEN` (Workers, D1 and R2 edit rights) and `CLOUDFLARE_ACCOUNT_ID` as secrets.
