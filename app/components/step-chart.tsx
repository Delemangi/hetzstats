import type { PointerEvent } from 'react';

import { useId, useMemo, useState } from 'react';

import type { Point } from '@/lib/history.ts';

import { formatDate, formatDateTime } from '@/lib/format.ts';

import { ticksFor, useWidth } from './chart-frame.ts';

export type ChartSeries = {
  // Slot 1 to 6. Fixed per location, so colours never move.
  color: number;
  label: string;
  points: Point[];
};

const HEIGHT = 240;
const MARGIN = { bottom: 28, left: 56, right: 14, top: 12 };
const PADDING_SHARE = 0.08;
const DAY = 86_400;

const valueAt = (points: Point[], at: number) =>
  points.findLast((point) => point.at <= at)?.value ?? null;

const anchorOf = (index: number, count: number) => {
  if (index === 0) {
    return 'start';
  }

  return index === count - 1 ? 'end' : 'middle';
};

export const StepChart = ({
  format,
  from,
  isStepped = true,
  series,
  title,
  to,
}: {
  format: (value: number) => string;
  from: number;
  isStepped?: boolean;
  series: ChartSeries[];
  title: string;
  to: number;
}) => {
  const { ref, width } = useWidth();
  const [hoverAt, setHoverAt] = useState<null | number>(null);
  const titleId = useId();
  const samples = useMemo(
    () =>
      [
        ...new Set([
          from,
          ...series.flatMap(({ points }) =>
            points
              .map((point) => point.at)
              .filter((at) => at >= from && at <= to),
          ),
          to,
        ]),
      ].toSorted((a, b) => a - b),
    [from, series, to],
  );
  const values = series
    .flatMap(({ points }) => points.map(({ value }) => value))
    .filter((value) => value !== null);

  if (values.length === 0) {
    return <p className="text-muted">Nothing recorded in this period yet.</p>;
  }

  const low = Math.min(...values);
  const high = Math.max(...values);
  const padding = (high - low || high || 1) * PADDING_SHARE;
  const ticks = ticksFor(Math.max(0, low - padding), high + padding);
  const bottom = ticks[0] ?? 0;
  const top = ticks.at(-1) ?? 1;
  const plotWidth = Math.max(1, width - MARGIN.left - MARGIN.right);
  const plotHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
  const span = Math.max(1, to - from);

  const x = (at: number) =>
    MARGIN.left +
    (Math.min(Math.max(at, from), to) - from) * (plotWidth / span);
  const y = (value: number) =>
    MARGIN.top + (1 - (value - bottom) / (top - bottom || 1)) * plotHeight;

  const path = (points: Point[]) => {
    let line = '';
    let isDrawing = false;

    for (const [index, { at, value }] of points.entries()) {
      if (value === null) {
        isDrawing = false;
      } else {
        const command = isDrawing ? 'L' : 'M';
        const next = points[index + 1]?.at ?? to;

        line += `${command}${x(at).toFixed(1)},${y(value).toFixed(1)}`;

        if (isStepped) {
          line += `H${x(next).toFixed(1)}`;
        }

        isDrawing = true;
      }
    }

    return line;
  };

  const handlePointer = (event: PointerEvent<SVGSVGElement>) => {
    const { left } = event.currentTarget.getBoundingClientRect();
    const share = (event.clientX - left - MARGIN.left) / plotWidth;

    setHoverAt(from + Math.min(1, Math.max(0, share)) * span);
  };

  const dates = width < 480 ? [from, to] : [from, from + span / 2, to];
  const formatTime = span < 3 * DAY ? formatDateTime : formatDate;
  const selected =
    hoverAt === null ? to : Math.min(to, Math.max(from, hoverAt));
  const sample = samples.findLastIndex((at) => at <= selected);
  const hoverX = x(selected);

  return (
    <figure
      className="relative m-0"
      ref={ref}
    >
      {series.length > 1 && (
        <figcaption className="mb-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
          {series.map(({ color, label }) => (
            <span
              className="inline-flex items-center gap-2"
              key={label}
            >
              <span
                className="h-0.5 w-5"
                style={{ background: `var(--series-${color})` }}
              />
              {label}
            </span>
          ))}
        </figcaption>
      )}
      <svg
        aria-labelledby={titleId}
        className="block max-w-full touch-pan-y"
        height={HEIGHT}
        onPointerDown={handlePointer}
        onPointerLeave={(event) => {
          if (event.pointerType !== 'touch') setHoverAt(null);
        }}
        onPointerMove={handlePointer}
        role="img"
        width={width}
      >
        <title id={titleId}>{title}</title>
        {ticks.map((tick) => (
          <g key={tick}>
            <line
              stroke="var(--line)"
              x1={MARGIN.left}
              x2={width - MARGIN.right}
              y1={y(tick)}
              y2={y(tick)}
            />
            <text
              dominantBaseline="middle"
              fill="var(--muted)"
              fontSize="12"
              textAnchor="end"
              x={MARGIN.left - 8}
              y={y(tick)}
            >
              {format(tick)}
            </text>
          </g>
        ))}
        {dates.map((at, index) => (
          <text
            fill="var(--muted)"
            fontSize="12"
            key={at}
            textAnchor={anchorOf(index, dates.length)}
            x={x(at)}
            y={HEIGHT - 8}
          >
            {formatTime(at)}
          </text>
        ))}
        {series.map(({ color, label, points }) => (
          <path
            d={path(points)}
            fill="none"
            key={label}
            stroke={`var(--series-${color})`}
            strokeLinejoin="round"
            strokeWidth="2"
          />
        ))}
        {hoverAt !== null && (
          <line
            stroke="var(--muted)"
            x1={hoverX}
            x2={hoverX}
            y1={MARGIN.top}
            y2={HEIGHT - MARGIN.bottom}
          />
        )}
      </svg>
      <input
        aria-label={`Explore ${title}`}
        aria-valuetext={[
          formatDateTime(selected),
          ...series.map(({ label, points }) => {
            const value = valueAt(points, selected);
            return `${label}: ${value === null ? 'no data' : format(value)}`;
          }),
        ].join(', ')}
        className="slider sr-only focus:not-sr-only"
        max={samples.length - 1}
        min={0}
        onBlur={() => {
          setHoverAt(null);
        }}
        onChange={(event) => {
          setHoverAt(samples[Number(event.target.value)] ?? null);
        }}
        onFocus={() => {
          setHoverAt(selected);
        }}
        type="range"
        value={sample}
      />
      {hoverAt !== null && (
        <div
          className="pointer-events-none absolute top-8 z-10 rounded-sm bg-ink px-3 py-2 text-sm text-paper"
          style={
            hoverX > width / 2
              ? { right: width - hoverX + 10 }
              : { left: hoverX + 10 }
          }
        >
          <p className="opacity-80">{formatDateTime(selected)}</p>
          {series.map(({ label, points }) => {
            const value = valueAt(points, selected);

            return (
              <p key={label}>
                <strong>{value === null ? 'no data' : format(value)}</strong>{' '}
                {label}
              </p>
            );
          })}
        </div>
      )}
    </figure>
  );
};
