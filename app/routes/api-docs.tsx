import { PageHeader } from '@/components/page.tsx';
import { pageMeta } from '@/lib/page-meta.ts';

import type { Route } from './+types/api-docs';

export const meta: Route.MetaFunction = () =>
  pageMeta(
    'Hetzner price API',
    'Free JSON API for Hetzner prices, stock, auction servers and their history. No key needed.',
  );

const ENDPOINTS: Array<[string, string]> = [
  ['/api/v1/cloud', 'Cloud types with price and stock per location'],
  ['/api/v1/dedicated', 'Dedicated servers with price and setup fee'],
  ['/api/v1/extras', 'IPv4, volumes, snapshots, load balancers'],
  ['/api/v1/products/cloud/cx23', 'Full history of one cloud type'],
  ['/api/v1/products/dedicated/ax42', 'Full history of one dedicated server'],
  ['/api/v1/auction', 'Auction servers on offer, with price guidance'],
  ['/api/v1/auction/{id}', 'One auction server and its price history'],
  ['/api/v1/price-guide', 'Usual and good prices by CPU and RAM'],
  [
    '/api/v1/expect?ram=64&cores=8',
    'What auction servers matching a search went for in the last 30 days',
  ],
  [
    '/api/v1/market',
    'Auction statistics for the last 90 days: hourly, and daily before 2027',
  ],
  ['/api/v1/changes', 'The latest 500 price and stock changes'],
  ['/api/v1/status', 'When each source was last read'],
];
const FEEDS: Array<[string, string]> = [
  ['/feed.xml', 'All price changes'],
  [
    '/feed.xml?stock=only&product=cloud:cax11',
    'Stock changes of one cloud type',
  ],
  ['/feed.xml?type=auction&ram=128&max=150', 'New auction servers that match'],
];

const List = ({ items }: { items: Array<[string, string]> }) => (
  <div className="table-scroll">
    <table>
      <tbody>
        {items.map(([path, text]) => (
          <tr key={path}>
            <td className="whitespace-nowrap font-semibold">
              {path.includes('{') ? (
                path
              ) : (
                <a
                  className="text-link"
                  href={path}
                >
                  {path}
                </a>
              )}
            </td>
            <td>{text}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const ApiDocs = () => (
  <>
    <PageHeader title="API and feeds">
      Free JSON, no key, usable from any website. Responses are cached for a
      minute, so asking more often gives you nothing new.
    </PageHeader>
    <h2 className="mb-3 text-xl">JSON</h2>
    <List items={ENDPOINTS} />
    <h2 className="mb-3 mt-10 text-xl">Atom feeds</h2>
    <p className="mb-3 max-w-prose text-muted">
      Add one to a feed reader, or to a Discord or Slack feed bot, to be told
      about changes without giving anyone your email address.
    </p>
    <List items={FEEDS} />
    <p className="mt-6 max-w-prose">
      Times are Unix seconds. Prices are net euros per month without IPv4,
      unless the name says otherwise.
    </p>
  </>
);

export default ApiDocs;
