import { asc } from 'drizzle-orm';
import { useEffect, useRef } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';

import { SettingsProvider } from '@/components/settings.tsx';
import { useSettings } from '@/lib/settings.ts';
import { cloudflareContext } from '~/context.ts';
import { taxRates } from '~/db/schema.ts';
import { publicKeyOf, storedKey } from '~/push/web-push.ts';
import { databaseOf } from '~/queries/shared.ts';

import type { Route } from './+types/layout';

export const loader = async ({ context }: Route.LoaderArgs) => ({
  // Lets a browser subscribe to alerts. Null where they are not set up.
  pushKey: publicKeyOf(storedKey(context.get(cloudflareContext).env)),
  taxes: await databaseOf(context)
    .select()
    .from(taxRates)
    .orderBy(asc(taxRates.country)),
});

export const shouldRevalidate = () => false;

// Hetzner names a few countries only by their code.
const REGIONS = new Intl.DisplayNames(['en'], { type: 'region' });

const LINKS = [
  ['/auction', 'Auction'],
  ['/cloud', 'Cloud'],
  ['/dedicated', 'Dedicated'],
  ['/compare', 'Compare'],
  ['/changes', 'Changes'],
] as const;

// Pages about the auction, shown as a second row on each of them.
const AUCTION = [
  ['/auction', 'Servers'],
  ['/auction/worth', 'Value'],
  ['/auction/timing', 'When to buy'],
  ['/prices', 'Price guide'],
  ['/cpus', 'CPUs'],
  ['/auction/market', 'Market'],
  ['/auction/guide', 'Guide'],
] as const;

const isAuctionPage = (pathname: string) =>
  ['/auction', '/prices', '/cpus'].some(
    (start) => pathname === start || pathname.startsWith(`${start}/`),
  );

const MORE = [
  ['/extras', 'Extras'],
  ['/api', 'API'],
  ['/about', 'About the data'],
] as const;

const THEMES = [
  ['system', 'System'],
  ['light', 'Light'],
  ['dark', 'Dark'],
] as const;

const PANEL_ID = 'price-settings';

const SettingsMenu = ({
  taxes,
}: {
  taxes: Array<{ code: string; country: string; rate: number }>;
}) => {
  const { settings, update } = useSettings();

  return (
    <>
      <button
        className="button text-sm max-sm:px-2 max-[360px]:text-xs max-[360px]:gap-1"
        popoverTarget={PANEL_ID}
        title="Price settings and theme"
        type="button"
      >
        <span className="sr-only">Price settings and theme: </span>
        <svg
          aria-hidden="true"
          fill="none"
          height="16"
          stroke="currentColor"
          viewBox="0 0 16 16"
          width="16"
        >
          <circle
            cx="8"
            cy="8"
            r="6"
          />
          <path
            d="M8 2a6 6 0 0 0 0 12Z"
            fill="currentColor"
          />
        </svg>
        {settings.vat > 0 ? `${settings.vat}% VAT` : 'Without VAT'}
        {settings.hasIpv4 && ', IPv4'}
        <svg
          aria-hidden="true"
          fill="none"
          height="10"
          stroke="currentColor"
          strokeWidth="2"
          viewBox="0 0 12 8"
          width="12"
        >
          <path d="M1 1l5 5 5-5" />
        </svg>
      </button>
      <div
        className="settings-panel space-y-5"
        id={PANEL_ID}
        popover="auto"
      >
        <label className="block">
          <span className="mb-1.5 block font-semibold">VAT</span>
          <select
            className="field w-full"
            onChange={(event) => {
              const tax = taxes.find(({ code }) => code === event.target.value);

              update({ country: tax?.code ?? 'OT', vat: tax?.rate ?? 0 });
            }}
            value={settings.country}
          >
            <option value="OT">Without VAT</option>
            {taxes
              .filter(({ rate }) => rate > 0)
              .map(({ code, country, rate }) => (
                <option
                  key={code}
                  value={code}
                >
                  {`${country === code ? (REGIONS.of(code) ?? country) : country} (${rate}%)`}
                </option>
              ))}
          </select>
        </label>
        <label className="flex min-h-10 cursor-pointer items-center gap-2.5">
          <input
            checked={settings.hasIpv4}
            className="size-4 accent-(--link)"
            onChange={(event) => {
              update({ hasIpv4: event.target.checked });
            }}
            type="checkbox"
          />
          <span>Include IPv4 address</span>
        </label>
        <fieldset>
          <legend className="mb-1.5 font-semibold">Theme</legend>
          <div className="flex gap-2">
            {THEMES.map(([value, label]) => (
              <label
                className="chip cursor-pointer text-sm"
                key={value}
              >
                <input
                  checked={settings.theme === value}
                  className="sr-only"
                  name="theme"
                  onChange={() => {
                    update({ theme: value });
                  }}
                  type="radio"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>
    </>
  );
};

const SiteLayout = ({ loaderData }: Route.ComponentProps) => {
  const { pathname } = useLocation();
  const navigationRef = useRef<HTMLElement>(null);

  // On phones the links scroll sideways; keep the current one in view.
  useEffect(() => {
    const centerLinks = () => {
      const links =
        navigationRef.current?.querySelectorAll<HTMLElement>(
          '[data-active="true"]',
        ) ?? [];
      for (const active of links) {
        const row = active.parentElement;
        if (row && row.scrollWidth > row.clientWidth) {
          row.scrollLeft +=
            active.getBoundingClientRect().left -
            row.getBoundingClientRect().left +
            (active.offsetWidth - row.clientWidth) / 2;
        }
      }
    };
    const observer = new ResizeObserver(centerLinks);
    if (navigationRef.current) observer.observe(navigationRef.current);
    return () => {
      observer.disconnect();
    };
  }, [pathname]);

  return (
    <SettingsProvider>
      <a
        className="sr-only focus:not-sr-only focus:absolute focus:z-20 focus:bg-tag focus:p-3 focus:text-tag-ink"
        href="#content"
      >
        Skip to content
      </a>
      <header
        className="relative z-10 border-b border-line bg-band"
        ref={navigationRef}
      >
        <div className="mx-auto grid max-w-7xl grid-cols-[1fr_auto] items-center gap-x-2 lg:gap-x-8 px-4 max-lg:pt-3 lg:grid-cols-[auto_1fr_auto]">
          <NavLink
            className="flex items-center gap-2.5 max-[360px]:gap-1 max-[360px]:text-base text-lg font-semibold tracking-tight"
            to="/"
          >
            <img
              alt=""
              height="26"
              src="/icon.svg"
              width="26"
            />
            <span>Hetzstats</span>
          </NavLink>
          <div className="lg:order-last">
            <SettingsMenu taxes={loaderData.taxes} />
          </div>
          <nav
            aria-label="Main"
            className="col-span-2 -mx-4 flex overflow-x-auto px-2 [scrollbar-width:none] lg:col-span-1 lg:mx-0"
          >
            {LINKS.map(([href, label]) => {
              const isActive =
                href === '/auction'
                  ? isAuctionPage(pathname)
                  : pathname === href || pathname.startsWith(`${href}/`);

              return (
                <NavLink
                  className={`whitespace-nowrap px-2.5 py-3 sm:px-3 sm:py-4 ${isActive ? 'font-medium shadow-[inset_0_-2px_0_var(--tag)]' : 'text-muted hover:text-ink'}`}
                  data-active={isActive}
                  end
                  key={href}
                  to={href}
                >
                  {label}
                </NavLink>
              );
            })}
          </nav>
        </div>
        {isAuctionPage(pathname) && (
          <nav
            aria-label="Auction"
            className="border-t border-line"
          >
            <div className="mx-auto flex max-w-7xl overflow-x-auto px-1 text-sm [scrollbar-width:none]">
              {AUCTION.map(([href, label]) => {
                const isCurrent =
                  pathname === href ||
                  (pathname.startsWith(`${href}/`) &&
                    AUCTION.every(([other]) => other !== pathname));

                return (
                  <NavLink
                    className={`whitespace-nowrap px-3 py-2.5 ${isCurrent ? 'font-medium text-link' : 'text-muted hover:text-ink'}`}
                    data-active={isCurrent}
                    end
                    key={href}
                    to={href}
                  >
                    {label}
                  </NavLink>
                );
              })}
            </div>
          </nav>
        )}
      </header>
      <main
        className="mx-auto max-w-7xl px-4 pb-24"
        id="content"
      >
        <Outlet />
      </main>
      <footer className="border-t border-line bg-band">
        <div className="mx-auto flex max-w-7xl flex-wrap justify-between gap-x-10 gap-y-6 px-4 py-10 text-sm text-muted">
          <p className="max-w-xl">
            Independent project, not affiliated with Hetzner Online GmbH. Prices
            are recorded from Hetzner&apos;s public sources and can be out of
            date. Check hetzner.com before you order.
          </p>
          <nav
            aria-label="More"
            className="flex flex-wrap gap-x-5 gap-y-1"
          >
            {MORE.map(([href, label]) => (
              <NavLink
                className="text-link"
                key={href}
                to={href}
              >
                {label}
              </NavLink>
            ))}
            <a
              className="text-link"
              href="/feed.xml"
            >
              Feed
            </a>
            <a
              className="text-link"
              href="https://github.com/Delemangi/hetzstats"
            >
              GitHub
            </a>
          </nav>
        </div>
      </footer>
    </SettingsProvider>
  );
};

export default SiteLayout;
