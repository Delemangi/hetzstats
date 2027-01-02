import type { ShouldRevalidateFunctionArgs } from 'react-router';

import { Link } from 'react-router';

import { CostChart } from '@/components/cost-chart.tsx';
import { MarketMap } from '@/components/market-map.tsx';
import { NeedControls } from '@/components/need-controls.tsx';
import { OptionTable } from '@/components/option-table.tsx';
import { PageHeader, Panel, Section } from '@/components/page.tsx';
import { Price } from '@/components/price.tsx';
import { totalCost } from '@/lib/cost.ts';
import { kindColor, KINDS, rankByCost } from '@/lib/market.ts';
import { onlyOnRefresh } from '@/lib/only-on-refresh.ts';
import { pageMeta } from '@/lib/page-meta.ts';
import { useSettings } from '@/lib/settings.ts';
import { useNeed } from '@/lib/use-need.ts';
import { loadRentalOptions } from '~/queries/rental-options.ts';
import { currentTime, databaseOf } from '~/queries/shared.ts';

import type { Route } from './+types/compare';

export const meta: Route.MetaFunction = () =>
  pageMeta(
    'Compare Hetzner cloud, dedicated and auction servers by total cost',
    'Say what you need and for how long. See the cheapest Hetzner server including setup fees.',
  );

export const shouldRevalidate = (change: ShouldRevalidateFunctionArgs) =>
  onlyOnRefresh(change);

export const loader = async ({ context }: Route.LoaderArgs) => ({
  options: await loadRentalOptions(databaseOf(context), currentTime()),
});

const SHOWN = 30;

const Compare = ({ loaderData }: Route.ComponentProps) => {
  const { need, params, set } = useNeed();
  const { settings } = useSettings();
  const { months } = need;
  const hidden = new Set(
    (params.get('without') ?? '').split(',').filter(Boolean),
  );
  const matches = rankByCost(
    loaderData.options.filter(({ kind }) => !hidden.has(kind)),
    need,
    settings.hasIpv4,
  );
  const bestOfKind = KINDS.flatMap((kind) => {
    const option = matches.find((item) => item.kind === kind);

    return option === undefined ? [] : [option];
  });
  // Many auction servers differ only in their drives. The cheapest of each
  // name and memory size stands for the rest.
  const more = new Map<string, number>();
  const firstOf = new Map<string, string>();
  const distinct = matches.filter((option) => {
    const key = `${option.kind} ${option.name} ${option.ramGb}`;
    const first = firstOf.get(key);

    if (first === undefined) {
      firstOf.set(key, option.id);

      return true;
    }

    more.set(first, (more.get(first) ?? 0) + 1);

    return false;
  });
  const [winner, runnerUp] = distinct;
  const cost = (option: (typeof matches)[number]) =>
    totalCost(option, months, settings.hasIpv4);
  const noKinds = KINDS.every((kind) => hidden.has(kind));
  const shown = distinct.slice(0, SHOWN);

  return (
    <>
      <PageHeader title="Compare total cost">
        Compare available servers over your rental term, including setup fees.
      </PageHeader>
      <div className="grid gap-x-12 gap-y-5 lg:grid-cols-[20rem_1fr]">
        <div>
          <NeedControls
            className="requirements grid gap-x-5 gap-y-2 max-lg:grid-cols-2"
            need={need}
            onChange={set}
          />
          <fieldset className="mt-5 flex flex-wrap gap-1.5">
            <legend className="mb-2 text-muted">Kinds of server</legend>
            {KINDS.map((kind) => (
              <label
                className="chip cursor-pointer text-sm"
                key={kind}
              >
                <input
                  checked={!hidden.has(kind)}
                  className="sr-only"
                  onChange={(event) => {
                    set(
                      'without',
                      KINDS.filter((other) =>
                        other === kind
                          ? !event.target.checked
                          : hidden.has(other),
                      ).join(','),
                    );
                  }}
                  type="checkbox"
                />
                <span
                  className="size-2.5 rounded-full"
                  style={{ background: kindColor(kind) }}
                />
                {kind}
              </label>
            ))}
          </fieldset>
        </div>
        {winner === undefined ? (
          <div
            className="panel self-start"
            role="status"
          >
            <h2 className="text-xl">
              {noKinds ? 'Choose a server type' : 'No matching servers'}
            </h2>
            <p className="mt-2 text-muted">
              {noKinds
                ? 'Select Cloud, Dedicated or Auction to see prices.'
                : 'Lower the minimum requirements or include other server types.'}
            </p>
            {hidden.size > 0 && (
              <button
                className="text-link mt-4"
                onClick={() => {
                  set('without', '');
                }}
                type="button"
              >
                Include all types
              </button>
            )}
          </div>
        ) : (
          <div
            aria-live="polite"
            className="panel self-start"
          >
            <h2 className="text-sm text-muted">
              Lowest total for {months} {months === 1 ? 'month' : 'months'}
            </h2>
            <div className="flex flex-wrap justify-between items-baseline gap-x-4 mt-1 text-2xl font-semibold">
              <Link
                className="hover:underline"
                to={winner.href}
              >
                {winner.name}
              </Link>
              <span className="text-cheaper">
                <Price net={cost(winner)} />
              </span>
            </div>
            <p className="mt-2">
              {winner.kind} ·{' '}
              <Price
                ipv4={winner.ipv4}
                net={winner.monthly}
              />{' '}
              per month ·{' '}
              {winner.setup > 0 ? (
                <>
                  <Price net={winner.setup} /> setup
                </>
              ) : (
                'No setup fee'
              )}
            </p>
            {runnerUp && cost(runnerUp) > cost(winner) && (
              <p className="mt-2 text-muted">
                Save <Price net={cost(runnerUp) - cost(winner)} /> compared with{' '}
                {runnerUp.name} over the same term.
              </p>
            )}
            <Link
              className="button button-main mt-4"
              to={winner.href}
            >
              View server
            </Link>
          </div>
        )}
      </div>
      {winner && (
        <>
          <p
            aria-live="polite"
            className="mb-2 mt-6 text-muted"
          >
            {distinct.length > SHOWN
              ? `The ${SHOWN} cheapest of ${distinct.length} servers and memory sizes, from ${matches.length} matches`
              : `${distinct.length} servers and memory sizes, from ${matches.length} matches`}
          </p>

          <OptionTable
            months={months}
            more={more}
            options={shown}
          />
          <p className="mt-6 max-w-[65ch] text-muted">
            A vCPU is a share of a physical core, or one thread of it, so four
            vCPUs do less work than four dedicated cores.
          </p>
          <div className="mt-8">
            {' '}
            {bestOfKind.length > 0 && (
              <Panel
                text="The cheapest match of each kind. Setup fees count for less the longer you keep the server."
                title="How long will you keep it?"
              >
                <CostChart
                  months={months}
                  options={bestOfKind}
                />
              </Panel>
            )}
          </div>
          <Section
            intro="Every dot is a server you can order now. Dimmed ones are too small, and the marked one is the cheapest match."
            title="Everything on sale"
          >
            <MarketMap
              best={matches[0]}
              need={need}
              options={loaderData.options.filter(
                ({ kind }) => !hidden.has(kind),
              )}
            />
          </Section>
        </>
      )}
    </>
  );
};

export default Compare;
