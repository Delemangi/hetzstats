import type { ReactNode } from 'react';

import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
} from 'react-router';

import type { Route } from './+types/root';

import './app.css';

// Runs before the first paint, so a saved theme never flashes.
const THEME_SCRIPT = `try{const t=JSON.parse(localStorage.getItem('hetzstats')||'{}').theme;if(t&&t!=='system')document.documentElement.dataset.theme=t}catch{}`;

export const links: Route.LinksFunction = () => [
  { href: '/icon.svg', rel: 'icon', type: 'image/svg+xml' },
  {
    href: '/feed.xml',
    rel: 'alternate',
    title: 'Hetzstats price changes',
    type: 'application/atom+xml',
  },
];

export const Layout = ({ children }: { children: ReactNode }) => (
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
      <Links />
    </head>
    <body>
      {children}
      <ScrollRestoration />
      <Scripts />
    </body>
  </html>
);

const App = () => <Outlet />;

export const ErrorBoundary = ({ error }: Route.ErrorBoundaryProps) => {
  const isMissing = isRouteErrorResponse(error) && error.status === 404;

  return (
    <main className="mx-auto max-w-2xl px-4 py-20">
      <h1 className="text-3xl">
        {isMissing ? 'This page does not exist' : 'This page failed to load'}
      </h1>
      <p className="mt-4 text-muted">
        {isMissing
          ? 'The server or product may never have been recorded here.'
          : 'The price data could not be read. Reload the page in a minute.'}
      </p>
      <p className="mt-6">
        <a
          className="text-link"
          href="/"
        >
          Go to the front page
        </a>
      </p>
    </main>
  );
};

export default App;
