import { Link } from 'react-router';

import type { ChangeEvent } from '~/queries/changes.ts';

import { cityOf } from '@/data/locations.ts';
import { describeChange, hrefOf } from '@/lib/describe-change.ts';
import { formatDateTime, formatSignedPercent } from '@/lib/format.ts';

const PERCENT = 100;

const LOWER_IS_BETTER = new Set(['priceMonthly', 'setup', 'trafficPrice']);

const toneOf = ({ field, newValue, oldValue }: ChangeEvent) => {
  const isUp = (newValue ?? 0) > (oldValue ?? 0);
  const isGood = LOWER_IS_BETTER.has(field) ? !isUp : isUp;

  return isGood === (field !== 'deprecated') ? 'text-cheaper' : 'text-dearer';
};

export const ChangeList = ({
  changes,
  hasName = true,
}: {
  changes: ChangeEvent[];
  // Off on a product's own page, where every row would repeat its name.
  hasName?: boolean;
}) => (
  <ol className="divide-y divide-line">
    {changes.map((change) => (
      <li
        className={`grid gap-x-5 gap-y-0.5 py-3 ${hasName ? 'sm:grid-cols-[10rem_9rem_1fr_auto]' : 'sm:grid-cols-[10rem_1fr_auto]'}`}
        key={change.id}
      >
        <time
          className="text-muted"
          dateTime={new Date(change.at * 1_000).toISOString()}
        >
          {formatDateTime(change.at)}
        </time>
        {hasName && (
          <Link
            className="text-link font-semibold"
            to={hrefOf(change.kind, change.productId)}
          >
            {change.name}
          </Link>
        )}
        <span>
          <span className={`font-semibold ${toneOf(change)}`}>
            {describeChange(change)}
          </span>
          {change.oldValue !== null &&
            change.oldValue !== 0 &&
            LOWER_IS_BETTER.has(change.field) &&
            ` (${formatSignedPercent(((change.newValue ?? 0) / change.oldValue - 1) * PERCENT)})`}
        </span>
        <span className="text-muted sm:text-end">
          {change.locations.map(cityOf).join(', ')}
        </span>
      </li>
    ))}
  </ol>
);
