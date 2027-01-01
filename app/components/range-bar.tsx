import type { Verdict } from '@/lib/guidance.ts';
import type { Summary } from '@/lib/statistics.ts';

const PERCENT = 100;

const DOTS: Record<Verdict, string> = {
  good: 'bg-cheaper',
  high: 'bg-dearer',
  usual: 'bg-ink',
};

// A small version of the price range: the thick part is the middle half of
// similar servers, the line their median, the dot this price.
export const RangeBar = ({
  price,
  scale,
  summary,
  verdict,
}: {
  price: null | number;
  // Shared by all rows of a table. Without it, each bar fills its own width.
  scale?: { high: number; low: number };
  summary: Summary;
  verdict: Verdict;
}) => {
  const low = scale?.low ?? Math.min(summary.min, price ?? summary.min);
  const high = scale?.high ?? Math.max(summary.max, price ?? summary.max);
  const span = Math.log(high / low) || 1;
  // A price beyond a shared scale stops at its end.
  const at = (value: number) =>
    Math.min(PERCENT, Math.max(0, (Math.log(value / low) / span) * PERCENT));
  const between = (from: number, to: number) => ({
    left: `${at(from)}%`,
    width: `max(2px, ${at(to) - at(from)}%)`,
  });

  return (
    <span
      aria-hidden="true"
      className="relative block h-5 w-full min-w-28"
    >
      <span
        className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-line"
        // The line also reaches a price outside the range of the others.
        style={between(
          Math.min(summary.min, price ?? summary.min),
          Math.max(summary.max, price ?? summary.max),
        )}
      />
      <span
        className="absolute top-1/2 h-2 -translate-y-1/2 rounded-full bg-muted/45"
        style={between(summary.p25, summary.p75)}
      />
      <span
        className="absolute top-0.5 h-4 w-0.5 -translate-x-1/2 bg-muted"
        style={{ left: `${at(summary.median)}%` }}
      />
      {price !== null && (
        <span
          className={`absolute top-1/2 size-3 -translate-1/2 rounded-full ring-2 ring-paper ${DOTS[verdict]}`}
          style={{ left: `${at(price)}%` }}
        />
      )}
    </span>
  );
};
