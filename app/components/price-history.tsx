import type { Point } from '@/lib/history.ts';

import { cityOf, LOCATION_ORDER } from '@/data/locations.ts';
import { formatDate, formatDateTime, formatPrice } from '@/lib/format.ts';
import { mergeSeries } from '@/lib/history.ts';
import { usePrice } from '@/lib/settings.ts';

import { StepChart } from './step-chart.tsx';

const DAY = 86_400;

// Price over time per location, with the same data as a table.
export const PriceHistory = ({
  now,
  series,
  title,
}: {
  now: number;
  series: Array<{ location: string; points: Point[] }>;
  title: string;
}) => {
  const toShown = usePrice();
  const merged = mergeSeries(series);
  const from = Math.min(
    ...series.flatMap(({ points }) => points.map(({ at }) => at)),
    now,
  );

  // A flat line over a few hours says less than this sentence.
  if (now - from < DAY && merged.every(({ points }) => points.length < 2)) {
    return (
      <p className="panel text-muted">
        {`No change since recording began on ${formatDate(from)}. The chart appears after the first full day.`}
      </p>
    );
  }

  return (
    <div className="panel">
      <StepChart
        format={formatPrice}
        from={from}
        series={merged.map(({ locations, points }) => ({
          color: Math.max(1, LOCATION_ORDER.indexOf(locations[0] ?? '') + 1),
          label: locations.map(cityOf).join(', '),
          points: points.map(({ at, value }) => ({
            at,
            value: value === null ? null : toShown(value),
          })),
        }))}
        title={title}
        to={now}
      />
      <details className="mt-3">
        <summary className="text-link w-fit">Show as table</summary>
        <div className="table-scroll mt-3">
          <table>
            <thead>
              <tr>
                <th scope="col">From</th>
                <th scope="col">Location</th>
                <th scope="col">Price</th>
              </tr>
            </thead>
            <tbody>
              {merged.flatMap(({ locations, points }) =>
                points.map(({ at, value }) => (
                  <tr key={`${locations.join('-')}-${at}`}>
                    <td>{formatDateTime(at)}</td>
                    <td>{locations.map(cityOf).join(', ')}</td>
                    <td>
                      {value === null ? 'none' : formatPrice(toShown(value))}
                    </td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
};
