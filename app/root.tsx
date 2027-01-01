import type { ReactNode } from 'react';

import { useEffect } from 'react';
import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useLocation,
} from 'react-router';

import type { Route } from './+types/root';

import { canonicalOf, SITE, structuredData } from './lib/seo.ts';
import './app.css';

// Runs before the first paint, so a saved theme never flashes.
const THEME_SCRIPT = `try{const t=JSON.parse(localStorage.getItem('hetzstats')||'{}').theme;if(t&&t!=='system')document.documentElement.dataset.theme=t}catch{}`;

export const links: Route.LinksFunction = () => [
  { href: '/icon.svg', rel: 'icon', type: 'image/svg+xml' },
  { href: '/apple-touch-icon.png', rel: 'apple-touch-icon' },
  {
    href: '/feed.xml',
    rel: 'alternate',
    title: 'Hetzstats price changes',
    type: 'application/atom+xml',
  },
];

export const Layout = ({ children }: { children: ReactNode }) => {
  const { pathname } = useLocation();
  const data = structuredData(pathname);

  return (
    <html
      lang="en"
      suppressHydrationWarning
    >
      <head>
        <meta charSet="utf-8" />
        <meta
          content="width=device-width, initial-scale=1"
          name="viewport"
        />
        {/* The site has its own dark theme, and Dark Reader hides the charts. */}
        <meta name="darkreader-lock" />
        {/* eslint-disable-next-line @eslint-react/dom-no-dangerously-set-innerhtml -- a constant, no user input */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <Meta />
        <link
          href={canonicalOf(pathname)}
          rel="canonical"
        />
        <meta
          content={canonicalOf(pathname)}
          property="og:url"
        />
        <meta
          content="website"
          property="og:type"
        />
        <meta
          content="Hetzstats"
          property="og:site_name"
        />
        <meta
          content={`${SITE}/og.png`}
          property="og:image"
        />
        <meta
          content="1200"
          property="og:image:width"
        />
        <meta
          content="630"
          property="og:image:height"
        />
        <meta
          content="summary_large_image"
          name="twitter:card"
        />
        <meta
          content="#0c0d0f"
          name="theme-color"
        />
        {data !== null && (
          <script
            // eslint-disable-next-line @eslint-react/dom-no-dangerously-set-innerhtml -- built from the path, with < escaped
            dangerouslySetInnerHTML={{
              __html: JSON.stringify(data).replaceAll('<', String.raw`\u003c`),
            }}
            type="application/ld+json"
          />
        )}
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
};

const RETRIES_KEY = 'hetzstats-retries';

const App = () => {
  // A page that loads resets the count of automatic reloads.
  useEffect(() => {
    sessionStorage.removeItem(RETRIES_KEY);
  }, []);

  return <Outlet />;
};

const RETRY_EVERY = 15_000;
const MOST_RETRIES = 5;

// Most failures are a lost connection or a new version of the site, and a
// reload cures both. The count stops an endless loop if it does not.
const useReloadWhenBack = (isActive: boolean) => {
  useEffect(() => {
    if (!isActive) {
      return undefined;
    }

    const retry = () => {
      const tries = Number(sessionStorage.getItem(RETRIES_KEY) ?? 0);

      if (!(navigator.onLine && tries < MOST_RETRIES)) {
        return;
      }

      sessionStorage.setItem(RETRIES_KEY, String(tries + 1));
      location.reload();
    };
    const timer = setInterval(retry, RETRY_EVERY);

    addEventListener('online', retry);

    return () => {
      clearInterval(timer);
      removeEventListener('online', retry);
    };
  }, [isActive]);
};

const ERROR_LINKS = [
  ['/', 'Front page'],
  ['/auction', 'Server auction'],
  ['/cloud', 'Cloud'],
  ['/dedicated', 'Dedicated servers'],
  ['/compare', 'Compare'],
];

export const ErrorBoundary = ({ error }: Route.ErrorBoundaryProps) => {
  const isMissing = isRouteErrorResponse(error) && error.status === 404;

  useReloadWhenBack(!isMissing);

  return (
    <main className="mx-auto max-w-2xl px-4 py-20">
      <title>
        {isMissing ? 'Page not found | Hetzstats' : 'Hetzstats is not loading'}
      </title>
      <h1 className="text-3xl">
        {isMissing ? 'This page does not exist' : 'This page failed to load'}
      </h1>
      <p className="mt-4 text-muted">
        {isMissing
          ? 'The server or product may never have been recorded here.'
          : 'The price data could not be read. The page tries again by itself.'}
      </p>
      <p className="mt-6 flex flex-wrap gap-x-6 gap-y-2">
        {ERROR_LINKS.map(([href, text]) => (
          <a
            className="text-link"
            href={href}
            key={href}
          >
            {text}
          </a>
        ))}
      </p>
    </main>
  );
};

export default App;
