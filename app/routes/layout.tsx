import { asc } from 'drizzle-orm';
import { NavLink, Outlet } from 'react-router';

import type { Settings } from '@/lib/settings.ts';

import { SettingsProvider } from '@/components/settings.tsx';
import { useSettings } from '@/lib/settings.ts';
import { taxRates } from '~/db/schema.ts';
import { databaseOf } from '~/queries/shared.ts';

import type { Route } from './+types/layout';

export const loader = async ({ context }: Route.LoaderArgs) => ({
  taxes: await databaseOf(context)
    .select()
    .from(taxRates)
    .orderBy(asc(taxRates.country)),
});

export const shouldRevalidate = () => false;

const LINKS = [
  ['/prices', 'What to pay'],
  ['/auction', 'Auction'],
  ['/cloud', 'Cloud'],
  ['/dedicated', 'Dedicated'],
  ['/compare', 'Compare'],
  ['/changes', 'Changes'],
] as const;

const SettingsBar = ({
  taxes,
}: {
  taxes: Array<{ code: string; country: string; rate: number }>;
}) => {
  const { settings, update } = useSettings();

  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
      <label className="flex items-center gap-2">
        <span>VAT</span>
        <select
          className="field max-w-44"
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
                {`${country} (${rate}%)`}
              </option>
            ))}
        </select>
      </label>
      <label className="flex min-h-10 cursor-pointer items-center gap-2">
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
      <label className="flex items-center gap-2">
        <span>Theme</span>
        <select
          className="field"
          onChange={(event) => {
            update({ theme: event.target.value as Settings['theme'] });
          }}
          value={settings.theme}
        >
          <option value="system">System</option>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>
      </label>
    </div>
  );
};

const SiteLayout = ({ loaderData }: Route.ComponentProps) => (
  <SettingsProvider>
    <a
      className="sr-only focus:not-sr-only focus:absolute focus:z-20 focus:bg-tag focus:p-3 focus:text-tag-ink"
      href="#content"
    >
      Skip to content
    </a>
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-1 px-4 py-3">
        <NavLink
          className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight"
          to="/"
        >
          <img
            alt=""
            height="28"
            src="/icon.svg"
            width="28"
          />
          <span>Hetzstats</span>
        </NavLink>
        <nav
          aria-label="Main"
          className="-mx-2 flex flex-wrap"
        >
          {LINKS.map(([href, label]) => (
            <NavLink
              className={({ isActive }) =>
                `whitespace-nowrap rounded-sm px-2.5 py-2 ${isActive ? 'bg-tag font-semibold text-tag-ink' : 'hover:underline'}`
              }
              key={href}
              to={href}
            >
              {label}
            </NavLink>
          ))}
        </nav>
      </div>
    </header>
    <div className="mx-auto max-w-6xl px-4 pt-4">
      <SettingsBar taxes={loaderData.taxes} />
    </div>
    <main
      className="mx-auto max-w-6xl px-4 pb-20 pt-10"
      id="content"
    >
      <Outlet />
    </main>
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-x-10 gap-y-3 px-4 py-8 text-sm text-muted">
        <p className="max-w-xl">
          Independent project, not affiliated with Hetzner Online GmbH. Prices
          are recorded from Hetzner&apos;s public sources and can be out of
          date. Check hetzner.com before you order.
        </p>
        <nav
          aria-label="More"
          className="flex flex-wrap gap-x-5 gap-y-1"
        >
          <NavLink
            className="text-link"
            to="/extras"
          >
            Extras
          </NavLink>
          <NavLink
            className="text-link"
            to="/api"
          >
            API
          </NavLink>
          <a
            className="text-link"
            href="/feed.xml"
          >
            Feed
          </a>
          <NavLink
            className="text-link"
            to="/about"
          >
            About the data
          </NavLink>
        </nav>
      </div>
    </footer>
  </SettingsProvider>
);

export default SiteLayout;
