import { Link } from 'react-router';

import type { ProductKind } from '~/sources/types.ts';

import { ChangeList } from '@/components/change-list.tsx';
import { PageHeader, Section } from '@/components/page.tsx';
import { MILESTONES } from '@/data/milestones.ts';
import { collapseFlips } from '@/lib/describe-change.ts';
import { formatDate } from '@/lib/format.ts';
import { pageMeta } from '@/lib/page-meta.ts';
import { loadChanges, PRICE_FIELDS, STOCK_FIELDS } from '~/queries/changes.ts';
import { databaseOf } from '~/queries/shared.ts';

import type { Route } from './+types/changes';

export const meta: Route.MetaFunction = () =>
  pageMeta(
    'Hetzner price changes and stock log',
    'A dated log of every Hetzner price, setup fee and stock change.',
  );

const VIEWS: Array<[string, string]> = [
  ['prices', 'Prices and line-up'],
  ['stock', 'Stock'],
];
const KINDS: Array<[string, string]> = [
  ['', 'Everything'],
  ['cloud', 'Cloud'],
  ['dedicated', 'Dedicated'],
  ['addon', 'Extras'],
];
const LIMIT = 150;
// Stock goes back and forth, so many rows are read to show that many days.
const READ_PER_SHOWN = 6;

const isKind = (value: null | string): value is ProductKind =>
  value === 'addon' || value === 'cloud' || value === 'dedicated';

export const loader = async ({ context, request }: Route.LoaderArgs) => {
  const { searchParams } = new URL(request.url);
  const asked = searchParams.get('kind');
  const kind = isKind(asked) ? asked : undefined;
  const view = searchParams.get('view') === 'stock' ? 'stock' : 'prices';

  return {
    changes: collapseFlips(
      await loadChanges(databaseOf(context), {
        fields: view === 'stock' ? STOCK_FIELDS : PRICE_FIELDS,
        kind,
        limit: view === 'stock' ? LIMIT * READ_PER_SHOWN : LIMIT,
      }),
    ).slice(0, LIMIT),
    kind: kind ?? '',
    view,
  };
};

const Tabs = ({
  active,
  hrefTo,
  items,
  label,
}: {
  active: string;
  hrefTo: (value: string) => string;
  items: Array<[string, string]>;
  label: string;
}) => (
  <nav
    aria-label={label}
    className="flex flex-wrap gap-1.5"
  >
    {items.map(([value, text]) => (
      <Link
        aria-current={value === active ? 'true' : undefined}
        className="chip text-sm"
        key={value}
        preventScrollReset
        to={hrefTo(value)}
      >
        {text}
      </Link>
    ))}
  </nav>
);

const feedHref = (kind: string, view: string) => {
  const params = new URLSearchParams();

  if (kind !== '') {
    params.set('kind', kind);
  }

  if (view === 'stock') {
    params.set('stock', 'only');
  }

  return params.size === 0 ? '/feed.xml' : `/feed.xml?${params.toString()}`;
};

const Changes = ({ loaderData }: Route.ComponentProps) => {
  const { changes, kind, view } = loaderData;

  return (
    <>
      <PageHeader title="Changes">
        Every change to prices, setup fees, traffic and stock, as recorded.
        Stock that goes back and forth is one line a day. Auction prices are on
        each server&apos;s own page.
      </PageHeader>
      <div className="mb-5 flex flex-wrap items-center gap-x-8 gap-y-2">
        <Tabs
          active={view}
          hrefTo={(value) => `?view=${value}&kind=${kind}`}
          items={VIEWS}
          label="What changed"
        />
        <Tabs
          active={kind}
          hrefTo={(value) => `?view=${view}&kind=${value}`}
          items={KINDS}
          label="Product"
        />
        <a
          className="text-link ms-auto"
          href={feedHref(kind, view)}
        >
          Get this as a feed
        </a>
      </div>
      {changes.length > 0 ? (
        <ChangeList changes={changes} />
      ) : (
        <p className="panel">
          {view === 'prices'
            ? 'No price has changed since recording began. Stock changes are under Stock.'
            : 'Nothing of this kind has changed since recording began.'}
        </p>
      )}

      {view === 'prices' && (
        <Section title="Announced before recording began">
          <ol className="space-y-5">
            {MILESTONES.map(({ date, text, title, url }) => (
              <li
                className="grid gap-x-6 sm:grid-cols-[8rem_1fr]"
                key={date}
              >
                <time
                  className="text-muted"
                  dateTime={date}
                >
                  {formatDate(Date.parse(date) / 1_000)}
                </time>
                <div className="max-w-prose">
                  <h3 className="text-base">
                    <a
                      className="text-link"
                      href={url}
                    >
                      {title}
                    </a>
                  </h3>
                  <p>{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </Section>
      )}
    </>
  );
};

export default Changes;
