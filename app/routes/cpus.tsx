import type { ShouldRevalidateFunctionArgs } from 'react-router';

import { Link, useSearchParams } from 'react-router';

import type { JudgedServer } from '~/queries/auction.ts';

import { useWidth } from '@/components/chart-frame.ts';
import { PageHeader, Section } from '@/components/page.tsx';
import { Price } from '@/components/price.tsx';
import { cpuSpec } from '@/data/cpus.ts';
import { formatEuro } from '@/lib/format.ts';
import { onlyOnRefresh } from '@/lib/only-on-refresh.ts';
import { pageMeta } from '@/lib/page-meta.ts';
import { usePrice } from '@/lib/settings.ts';
import { loadAuction } from '~/queries/auction.ts';
import { currentTime, databaseOf } from '~/queries/shared.ts';

import type { Route } from './+types/cpus';

const POINTS = 1_000;

export const meta: Route.MetaFunction = () =>
  pageMeta(
    'Hetzner auction CPUs by price and performance',
    'Every CPU in the Hetzner server auction with its Geekbench score, its cheapest price right now and what 1,000 points of performance cost.',
  );

export const shouldRevalidate = (change: ShouldRevalidateFunctionArgs) =>
  onlyOnRefresh(change);

export const loader = async ({ context }: Route.LoaderArgs) => {
  const servers = await loadAuction(databaseOf(context), currentTime());
  const groups = Map.groupBy(servers, ({ cpuSlug }) => cpuSlug);
  const cpus = Array.from(groups.values(), (group) => ({
    cheapest: group.toSorted((a, b) => a.price - b.price)[0],
    count: group.length,
  }))
    .filter(
      (entry): entry is { cheapest: JudgedServer; count: number } =>
        entry.cheapest !== undefined,
    )
    .map(({ cheapest, count }) => {
      const spec = cpuSpec(cheapest.cpuSlug, 1);

      return {
        cores: spec?.cores ?? null,
        count,
        ipv4: cheapest.ipv4Price,
        lowest: cheapest.price,
        name: cheapest.cpu,
        score: spec?.score ?? null,
        slug: cheapest.cpuSlug,
        threads: spec?.threads ?? null,
        year: spec?.year ?? null,
      };
    });
  // No cheaper CPU is faster than these.
  const ranked = cpus
    .filter(({ score }) => score !== null)
    .toSorted((a, b) => a.lowest - b.lowest);
  const frontier = new Set<string>();
  let fastest = 0;

  for (const { score, slug } of ranked) {
    if (score === null || score <= fastest) {
      continue;
    }

    fastest = score;
    frontier.add(slug);
  }

  return {
    cpus: cpus
      .map((cpu) => ({ ...cpu, isFrontier: frontier.has(cpu.slug) }))
      .toSorted(
        (a, b) =>
          (a.score === null ? Infinity : a.lowest / a.score) -
            (b.score === null ? Infinity : b.lowest / b.score) ||
          a.lowest - b.lowest,
      ),
  };
};

type Cpu = Route.ComponentProps['loaderData']['cpus'][number];

const HEIGHT = 340;
const MARGIN = { bottom: 34, left: 52, right: 16, top: 14 };
const PRICE_TICKS = [50, 100, 200, 400, 800, 1_600];
const LABEL_CHARACTER = 6.5;
const LABEL_HEIGHT = 18;
const SCORE_STEP = 5_000;

const VENDOR = /^(?:AMD|Intel) /u;
const shortName = (name: string) => name.replace(VENDOR, '');

const ValueChart = ({ cpus }: { cpus: Cpu[] }) => {
  const { ref, width } = useWidth();
  const toShown = usePrice();
  const scored = cpus
    .map((cpu) => ({ ...cpu, price: toShown(cpu.lowest, cpu.ipv4) }))
    .filter((cpu): cpu is typeof cpu & { score: number } => cpu.score !== null);
  if (scored.length === 0)
    return <p className="text-muted">No benchmark scores for these CPUs.</p>;
  const prices = scored.map(({ price }) => price);
  const low = Math.log(Math.min(...prices) * 0.85);
  const high = Math.log(Math.max(...prices) * 1.15);
  const top =
    Math.ceil(Math.max(...scored.map(({ score }) => score)) / SCORE_STEP) *
    SCORE_STEP;
  const x = (price: number) =>
    MARGIN.left +
    ((Math.log(price) - low) / (high - low)) *
      (width - MARGIN.left - MARGIN.right);
  const y = (score: number) =>
    HEIGHT -
    MARGIN.bottom -
    (score / top) * (HEIGHT - MARGIN.top - MARGIN.bottom);
  const frontier = scored
    .filter(({ isFrontier }) => isFrontier)
    .toSorted((a, b) => a.price - b.price);
  // Names are drawn for the fastest first, and left out where one would run
  // into a name that is already there. Every point still names itself on hover.
  const boxes: Array<{ left: number; right: number; top: number }> = [];
  const labelled = new Set<string>();

  for (const cpu of frontier.toReversed()) {
    const isLeft = x(cpu.price) > width - 150;
    const length = shortName(cpu.name).length * LABEL_CHARACTER;
    const left = x(cpu.price) + (isLeft ? -9 - length : 9);
    const box = { left, right: left + length, top: y(cpu.score) - 8 };

    if (
      boxes.some(
        (other) =>
          !(
            box.left > other.right ||
            box.right < other.left ||
            Math.abs(box.top - other.top) > LABEL_HEIGHT
          ),
      )
    ) {
      continue;
    }

    boxes.push(box);
    labelled.add(cpu.slug);
  }

  return (
    <figure
      aria-label="Geekbench score against the cheapest price of each CPU"
      ref={ref}
    >
      <svg
        height={HEIGHT}
        width={width}
      >
        {Array.from({ length: top / SCORE_STEP + 1 }, (_, step) => (
          <g key={step}>
            <line
              stroke="var(--line)"
              x1={MARGIN.left}
              x2={width - MARGIN.right}
              y1={y(step * SCORE_STEP)}
              y2={y(step * SCORE_STEP)}
            />
            <text
              className="num fill-muted text-xs"
              dy="0.32em"
              textAnchor="end"
              x={MARGIN.left - 8}
              y={y(step * SCORE_STEP)}
            >
              {(step * SCORE_STEP).toLocaleString('en-GB')}
            </text>
          </g>
        ))}
        {PRICE_TICKS.filter(
          (tick) => Math.log(tick) > low && Math.log(tick) < high,
        ).map((tick) => (
          <text
            className="num fill-muted text-xs"
            key={tick}
            textAnchor="middle"
            x={x(tick)}
            y={HEIGHT - 10}
          >
            {formatEuro(tick)}
          </text>
        ))}
        <polyline
          fill="none"
          points={frontier
            .flatMap((cpu, index) => [
              ...(index === 0
                ? []
                : [`${x(cpu.price)},${y(frontier[index - 1]?.score ?? 0)}`]),
              `${x(cpu.price)},${y(cpu.score)}`,
            ])
            .join(' ')}
          stroke="var(--cheaper)"
          strokeWidth="2"
        />
        {scored.map((cpu) => (
          <Link
            aria-label={`${cpu.name}: ${cpu.score.toLocaleString('en-GB')} points from ${formatEuro(cpu.price)}`}
            key={cpu.slug}
            to={`/cpus/${cpu.slug}`}
          >
            <circle
              cx={x(cpu.price)}
              cy={y(cpu.score)}
              fill="transparent"
              r="14"
            />
            <circle
              cx={x(cpu.price)}
              cy={y(cpu.score)}
              fill={cpu.isFrontier ? 'var(--cheaper)' : 'var(--bar)'}
              r={cpu.isFrontier ? 5 : 4}
              stroke="var(--paper)"
              strokeWidth="2"
            />
            <title>{`${cpu.name}: ${cpu.score.toLocaleString('en-GB')} points from ${formatEuro(cpu.price)}`}</title>
            {labelled.has(cpu.slug) && (
              <text
                className="narrow fill-ink text-xs"
                textAnchor={x(cpu.price) > width - 150 ? 'end' : 'start'}
                x={x(cpu.price) + (x(cpu.price) > width - 150 ? -9 : 9)}
                y={y(cpu.score) - 8}
              >
                {shortName(cpu.name)}
              </text>
            )}
          </Link>
        ))}
      </svg>
      <p className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted">
        <span className="flex items-center gap-2">
          <span className="led led-good" /> Fastest at its price
        </span>
        <span className="flex items-center gap-2">
          <span className="led bg-(--bar)" /> Other CPUs
        </span>
        <span>
          Up is faster, left is cheaper. Prices are on a scale that doubles.
        </span>
      </p>
    </figure>
  );
};

const Cpus = ({ loaderData }: Route.ComponentProps) => {
  const { cpus } = loaderData;
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const results = cpus.filter((cpu) =>
    cpu.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const [best] = cpus;

  return (
    <>
      <PageHeader title="Which CPU gives the most for the money?">
        Every CPU in the auction with its benchmark score and its cheapest price
        right now.
        {best !== undefined &&
          best.score !== null &&
          ` The ${best.name} is the best value today.`}
      </PageHeader>

      <div className="mb-4 flex items-center flex-wrap gap-3">
        <label className="flex items-center gap-2 max-w-full">
          <span className="shrink-0 font-semibold text-sm">Find a CPU</span>
          <input
            className="field min-w-0 w-full"
            onChange={(event) => {
              const q = event.target.value;
              setParams(q === '' ? {} : { q }, {
                preventScrollReset: true,
                replace: true,
              });
            }}
            placeholder="Ryzen, i7-8700…"
            type="search"
            value={query}
          />
        </label>
        <span
          className="text-muted"
          role="status"
        >
          {results.length} of {cpus.length} CPUs
        </span>
        <a
          className="text-link"
          href="#cpu-prices"
        >
          Jump to prices
        </a>
      </div>
      {results.length === 0 ? (
        <p className="panel">
          No CPUs match.{' '}
          <button
            className="text-link"
            onClick={() => {
              setParams({});
            }}
            type="button"
          >
            Clear search
          </button>
        </p>
      ) : (
        <>
          <div className="panel">
            <ValueChart cpus={results} />
          </div>

          <Section
            intro="Sorted by what 1,000 benchmark points cost per month. Memory and drives differ between servers, so open a CPU to see them."
            title="CPU prices and performance"
          >
            <div
              className="table-scroll cpu-prices"
              id="cpu-prices"
            >
              <table>
                <thead>
                  <tr>
                    <th scope="col">CPU</th>
                    <th
                      className="number"
                      scope="col"
                    >
                      Cores / threads
                    </th>
                    <th
                      className="number"
                      scope="col"
                    >
                      Released
                    </th>
                    <th
                      className="number"
                      scope="col"
                    >
                      Geekbench 6
                    </th>
                    <th
                      className="number"
                      scope="col"
                    >
                      On offer
                    </th>
                    <th
                      className="number"
                      scope="col"
                    >
                      From
                    </th>
                    <th
                      className="number"
                      scope="col"
                    >
                      Per 1,000 points
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((cpu) => (
                    <tr key={cpu.slug}>
                      <th scope="row">
                        <Link
                          className="whitespace-nowrap hover:underline"
                          to={`/cpus/${cpu.slug}`}
                        >
                          {cpu.name}
                        </Link>
                      </th>
                      <td className="number">
                        {cpu.cores === null
                          ? ''
                          : `${cpu.cores} / ${cpu.threads}`}
                      </td>
                      <td className="number">{cpu.year}</td>
                      <td className="number">
                        {cpu.score === null ? (
                          <span className="text-muted">No score</span>
                        ) : (
                          <span className="num">
                            {cpu.score.toLocaleString('en-GB')}
                          </span>
                        )}
                      </td>
                      <td className="number">{cpu.count}</td>
                      <td className="number">
                        <Price
                          ipv4={cpu.ipv4}
                          net={cpu.lowest}
                        />
                      </td>
                      <td className="number">
                        {cpu.score !== null && (
                          <span className={cpu === best ? 'best' : ''}>
                            <Price
                              ipv4={(cpu.ipv4 / cpu.score) * POINTS}
                              net={(cpu.lowest / cpu.score) * POINTS}
                            />
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-4 max-w-prose text-sm text-muted">
              Scores are Geekbench 6 multi-core results per CPU, from the{' '}
              <a
                className="text-link"
                href="https://github.com/r59q/geekbench-cpu-specs"
              >
                geekbench-cpu-specs
              </a>{' '}
              list. They measure the CPU alone, and the test gains little beyond
              about 16 cores, so CPUs with many cores do better under fully
              parallel work than their score says. A server with two CPUs counts
              double.
            </p>
          </Section>
        </>
      )}
    </>
  );
};

export default Cpus;
