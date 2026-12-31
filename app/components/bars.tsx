import type { ReactNode } from 'react';

import { Link } from 'react-router';

const PERCENT = 100;
// Leaves room for the number and the note after the longest bar.
const WIDEST = 45;

export type Bar = {
  href?: string;
  label: string;
  note?: ReactNode;
  value: number;
};

// Horizontal bars with the number at the end of each.
export const BarList = ({
  bars,
  color = 'var(--bar)',
  format,
}: {
  bars: Bar[];
  color?: string;
  format: (value: number) => string;
}) => {
  const highest = Math.max(...bars.map(({ value }) => value), 1);

  return (
    <ul className="space-y-2.5">
      {bars.map(({ href, label, note, value }) => (
        <li
          className="grid grid-cols-[minmax(0,7rem)_1fr] sm:grid-cols-[minmax(0,10rem)_1fr] items-center gap-3"
          key={label}
        >
          {href === undefined ? (
            <span className="narrow truncate">{label}</span>
          ) : (
            <Link
              className="narrow truncate hover:underline"
              to={href}
            >
              {label}
            </Link>
          )}
          <span className="flex items-center gap-2.5">
            <span
              className="h-3 min-w-0.5 rounded-e-sm"
              style={{
                background: color,
                width: `${(value / highest) * WIDEST}%`,
              }}
            />
            <span className="num whitespace-nowrap font-medium">
              {format(value)}
            </span>
            {note !== undefined && (
              <span className="truncate text-sm text-muted">{note}</span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
};

export type Column = {
  isMuted?: boolean;
  // Shown under the axis. Leave it out for most columns.
  label?: string;
  title: string;
  // For the one or two bars worth looking at first.
  tone?: 'good' | 'soon';
  value: number;
};

const TONES = { good: 'var(--cheaper)', soon: 'var(--soon)' };

// Upright bars with a label on hover or focus.
export const Columns = ({
  color = 'var(--bar)',
  columns,
  height = 180,
  title,
}: {
  color?: string;
  columns: Column[];
  height?: number;
  title: string;
}) => {
  const highest = Math.max(...columns.map(({ value }) => value), 1);

  return (
    <figure
      aria-label={title}
      className="mt-auto"
    >
      <ol
        className="flex items-stretch gap-0.5 border-b border-line"
        style={{ height }}
      >
        {columns.map((column) => (
          <li
            className="group relative flex min-w-0 flex-1 flex-col justify-end"
            key={column.title}
          >
            <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden w-max max-w-44 -translate-x-1/2 rounded-sm bg-ink px-2.5 py-1.5 text-sm text-paper group-hover:block">
              {column.title}
            </span>
            <span className="sr-only">{column.title}</span>
            <span
              className="rounded-t-sm group-hover:brightness-125"
              style={{
                background:
                  column.tone === undefined ? color : TONES[column.tone],
                height: `${(column.value / highest) * PERCENT}%`,
                minHeight: column.value > 0 ? 2 : 0,
                opacity: column.isMuted === true ? 0.3 : 1,
              }}
            />
          </li>
        ))}
      </ol>
      <div
        aria-hidden="true"
        className="mt-1.5 flex gap-0.5 text-xs text-muted"
      >
        {columns.map(({ label, title: key }) => (
          <span
            className="min-w-0 flex-1 overflow-visible whitespace-nowrap"
            key={key}
          >
            {label}
          </span>
        ))}
      </div>
    </figure>
  );
};
