import type { Point } from '@/lib/history.ts';

import { formatDateTime, formatPercent } from '@/lib/format.ts';
import { shareOfTime } from '@/lib/history.ts';

const PERCENT = 100;

// A bar over time: filled while in stock, hatched while unknown.
export const StockStrip = ({
  from,
  gaps,
  label,
  points,
  to,
}: {
  from: number;
  gaps: Array<{ from: number; to: number }>;
  label: string;
  points: Point[];
  to: number;
}) => {
  const span = Math.max(1, to - from);
  const place = (start: number, end: number) => {
    const left = Math.max(start, from);
    const right = Math.min(end, to);

    return {
      left: `${((left - from) / span) * PERCENT}%`,
      width: `${(Math.max(0, right - left) / span) * PERCENT}%`,
    };
  };
  const share = shareOfTime(points, from, to);

  return (
    <div className="grid grid-cols-[7rem_1fr_3.5rem] items-center gap-3 py-1.5 sm:grid-cols-[9rem_1fr_4rem]">
      <span className="truncate">{label}</span>
      <span className="relative block h-5 overflow-hidden rounded-xs bg-line">
        {points.map((point, index) =>
          point.value === 1 ? (
            <span
              className="absolute inset-y-0 bg-cheaper"
              key={point.at}
              style={place(point.at, points[index + 1]?.at ?? to)}
              title={`In stock from ${formatDateTime(point.at)}`}
            />
          ) : null,
        )}
        {gaps.map((gap) => (
          <span
            className="absolute inset-y-0 bg-paper [background-image:repeating-linear-gradient(45deg,var(--muted)_0_1px,transparent_1px_5px)]"
            key={gap.from}
            style={place(gap.from, gap.to)}
            title="Not recorded"
          />
        ))}
      </span>
      <span className="text-end text-sm">
        {share === null ? '' : formatPercent(share * PERCENT)}
      </span>
    </div>
  );
};
