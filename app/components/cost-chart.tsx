import type { PointerEvent } from 'react';

import { useId, useState } from 'react';

import type { RentalOption } from '@/lib/cost.ts';

import { totalCost } from '@/lib/cost.ts';
import { formatEuro, formatPrice } from '@/lib/format.ts';
import { kindColor } from '@/lib/market.ts';
import { usePrice, useSettings } from '@/lib/settings.ts';

import { ticksFor, useWidth } from './chart-frame.ts';

const HEIGHT = 280;
const MARGIN = { bottom: 40, left: 56, right: 16, top: 12 };
const LAST_MONTH = 36;
const MONTHS = Array.from({ length: LAST_MONTH }, (_, index) => index + 1);
const MONTH_TICKS = [1, 6, 12, 24, 36];

// Average monthly cost by how long a server is kept. A setup fee weighs less
// the longer it is spread, so lines with one fall and can cross the others.
export const CostChart = ({
  months,
  options,
}: {
  months: number;
  options: RentalOption[];
}) => {
  const { ref, width } = useWidth();
  const titleId = useId();
  const toShown = usePrice();
  const { settings } = useSettings();
  const [hovered, setHovered] = useState<null | number>(null);

  const lines = options.map((option) => ({
    option,
    values: MONTHS.map((month) =>
      toShown(totalCost(option, month, settings.hasIpv4) / month),
    ),
  }));
  const values = lines.flatMap((line) => line.values);
  const ticks = ticksFor(0, Math.max(...values, 1));
  const top = ticks.at(-1) ?? 1;
  const plotWidth = width - MARGIN.left - MARGIN.right;
  const plotHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
  const x = (month: number) =>
    MARGIN.left + ((month - 1) / (LAST_MONTH - 1)) * plotWidth;
  const y = (value: number) => MARGIN.top + (1 - value / top) * plotHeight;
  const shown = hovered ?? Math.min(months, LAST_MONTH);

  const pathOf = (monthly: number[]) =>
    monthly
      .map(
        (value, index) =>
          `${index === 0 ? 'M' : 'L'}${x(index + 1).toFixed(1)},${y(value).toFixed(1)}`,
      )
      .join('');

  const handlePointer = (event: PointerEvent<SVGSVGElement>) => {
    const { left } = event.currentTarget.getBoundingClientRect();
    const share = (event.clientX - left - MARGIN.left) / plotWidth;

    setHovered(
      Math.round(1 + Math.min(1, Math.max(0, share)) * (LAST_MONTH - 1)),
    );
  };

  return (
    <div ref={ref}>
      <ul className="mb-4 flex flex-wrap gap-x-8 gap-y-2">
        {lines.map(({ option, values: monthly }) => (
          <li
            className="flex items-center gap-2.5"
            key={option.id}
          >
            <span
              className="h-1 w-5 rounded-full"
              style={{ background: kindColor(option.kind) }}
            />
            <span>
              {option.name}{' '}
              <strong className="whitespace-nowrap">
                {formatPrice(monthly[shown - 1] ?? 0)}
              </strong>
            </span>
          </li>
        ))}
        <li className="text-muted">
          {`a month when kept for ${shown} ${shown === 1 ? 'month' : 'months'}`}
        </li>
      </ul>
      <svg
        aria-labelledby={titleId}
        className="block max-w-full touch-pan-y"
        height={HEIGHT}
        onPointerDown={handlePointer}
        onPointerLeave={(event) => {
          if (event.pointerType !== 'touch') setHovered(null);
        }}
        onPointerMove={handlePointer}
        role="img"
        width={width}
      >
        <title id={titleId}>Average monthly cost by rental time</title>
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
              {formatEuro(tick)}
            </text>
          </g>
        ))}
        {MONTH_TICKS.map((month) => (
          <text
            fill="var(--muted)"
            fontSize="12"
            key={month}
            textAnchor={month === LAST_MONTH ? 'end' : 'middle'}
            x={x(month)}
            y={HEIGHT - 18}
          >
            {month === 1 ? '1 month' : month}
          </text>
        ))}
        <line
          stroke="var(--muted)"
          x1={x(shown)}
          x2={x(shown)}
          y1={MARGIN.top}
          y2={HEIGHT - MARGIN.bottom}
        />
        {lines.map(({ option, values: monthly }) => (
          <g key={option.id}>
            <path
              d={pathOf(monthly)}
              fill="none"
              stroke={kindColor(option.kind)}
              strokeLinejoin="round"
              strokeWidth="2.5"
            />
            <circle
              cx={x(shown)}
              cy={y(monthly[shown - 1] ?? 0)}
              fill={kindColor(option.kind)}
              r="5"
              stroke="var(--surface)"
              strokeWidth="2"
            />
          </g>
        ))}
      </svg>
      <input
        aria-label="Explore monthly costs"
        aria-valuetext={[
          `${shown} months`,
          ...lines.map(
            ({ option, values: monthly }) =>
              `${option.name}: ${formatPrice(monthly[shown - 1] ?? 0)}`,
          ),
        ].join(', ')}
        className="slider sr-only focus:not-sr-only"
        max={LAST_MONTH}
        min={1}
        onBlur={() => {
          setHovered(null);
        }}
        onChange={(event) => {
          setHovered(Number(event.target.value));
        }}
        type="range"
        value={shown}
      />
    </div>
  );
};
