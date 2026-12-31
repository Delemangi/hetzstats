import type { PointerEvent } from 'react';

import { useId, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';

import type { RentalOption } from '@/lib/cost.ts';
import type { Need } from '@/lib/market.ts';

import { cityOf } from '@/data/locations.ts';
import { formatEuro, formatPrice } from '@/lib/format.ts';
import { kindColor, meetsNeed } from '@/lib/market.ts';
import { usePrice } from '@/lib/settings.ts';

import { useWidth } from './chart-frame.ts';

const HEIGHT = 520;
const MARGIN = { bottom: 44, left: 54, right: 6, top: 34 };
const TICKS = [5, 10, 20, 50, 100, 200, 500, 1_000, 2_000];
const NARROW = 560;
const REACH = 26;
const LABEL_WIDTH = 22;

type Dot = { option: RentalOption; price: number; x: number; y: number };

// The free place closest to the middle: 0, then a step right, left, and so on.
const findOffset = (
  near: Dot[],
  y: number,
  center: number,
  halfWidth: number,
  gap: number,
) => {
  for (let step = 0; step * (gap / 2) <= halfWidth * 2; step += 1) {
    const side = step % 2 === 0 ? 1 : -1;
    const offset = Math.ceil(step / 2) * (gap / 2) * side;
    const isFree = near.every(
      (dot) => Math.hypot(dot.x - center - offset, dot.y - y) >= gap,
    );

    if (isFree && Math.abs(offset) <= halfWidth) {
      return offset;
    }
  }

  return 0;
};

// Moves dots sideways until they no longer cover each other.
const spread = (
  dots: Dot[],
  center: number,
  halfWidth: number,
  gap: number,
) => {
  const placed: Dot[] = [];

  for (const dot of dots) {
    const near = placed.filter(({ y }) => Math.abs(y - dot.y) < gap);

    placed.push({
      ...dot,
      x: center + findOffset(near, dot.y, center, halfWidth, gap),
    });
  }

  return placed;
};

const useLayout = (options: RentalOption[], width: number) => {
  const toShown = usePrice();

  return useMemo(() => {
    const radius = width < NARROW ? 3 : 4.5;
    const groups = [...Map.groupBy(options, ({ ramGb }) => ramGb)].toSorted(
      ([a], [b]) => a - b,
    );
    const plotWidth = width - MARGIN.left - MARGIN.right;
    const prices = options.map(({ ipv4, monthly }) => toShown(monthly, ipv4));
    const low = Math.log(Math.min(...prices, 5) * 0.88);
    const high = Math.log(Math.max(...prices, 100) * 1.08);
    const y = (price: number) =>
      MARGIN.top +
      (1 - (Math.log(price) - low) / (high - low)) *
        (HEIGHT - MARGIN.top - MARGIN.bottom);

    // A column is as wide as its longest row of equal prices needs.
    const weights = groups.map(([, group]) => {
      const rows = Map.groupBy(group, ({ ipv4, monthly }) =>
        Math.round(y(toShown(monthly, ipv4)) / (radius * 2)),
      );

      return Math.max(...rows.values().map(({ length }) => length)) + 2;
    });
    const total = weights.reduce((sum, weight) => sum + weight, 0) || 1;

    let left = MARGIN.left;
    const columns = groups.map(([ramGb, group], index) => {
      const columnWidth = ((weights[index] ?? 1) / total) * plotWidth;
      const center = left + columnWidth / 2;
      const dots = group
        .map((option): Dot => {
          const price = toShown(option.monthly, option.ipv4);

          return { option, price, x: center, y: y(price) };
        })
        .toSorted((a, b) => b.y - a.y);
      const column = {
        center,
        dots: spread(dots, center, columnWidth / 2 - radius, radius * 2 + 1.5),
        left,
        ramGb,
        width: columnWidth,
      };

      left += columnWidth;

      return column;
    });
    const ticks = TICKS.filter((tick) => {
      const at = Math.log(tick);

      return at >= low && at <= high;
    });

    return { columns, radius, ticks, y };
  }, [options, toShown, width]);
};

// Every server that can be ordered now, by memory and monthly price.
export const MarketMap = ({
  best,
  need,
  options,
}: {
  best: RentalOption | undefined;
  need: Need;
  options: RentalOption[];
}) => {
  const { ref, width } = useWidth();
  const navigate = useNavigate();
  const titleId = useId();
  const [active, setActive] = useState<Dot | null>(null);
  const { columns, radius, ticks, y } = useLayout(options, width);
  const dots = columns.flatMap((column) => column.dots);
  const winner = dots.find(({ option }) => option.id === best?.id);
  const reachable = columns.find(({ ramGb }) => ramGb >= need.ram);
  // On phones some sizes sit too close together to label each one.
  const labelled: typeof columns = [];

  for (const column of columns) {
    if (column.center - (labelled.at(-1)?.center ?? -Infinity) > LABEL_WIDTH) {
      labelled.push(column);
    }
  }

  const plotBottom = HEIGHT - MARGIN.bottom;

  const nearest = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const px = event.clientX - box.left;
    const py = event.clientY - box.top;
    let found: Dot | null = null;
    let distance = REACH;

    for (const dot of dots) {
      const away = Math.hypot(dot.x - px, dot.y - py);

      if (away >= distance) {
        continue;
      }

      distance = away;
      found = dot;
    }

    return found;
  };

  const open = (event: PointerEvent<SVGSVGElement>) => {
    const dot = nearest(event);

    // On touch screens the first tap only shows what the dot is.
    if (
      dot !== null &&
      (event.pointerType === 'mouse' || dot.option.id === active?.option.id)
    ) {
      void navigate(dot.option.href);
    } else {
      setActive(dot);
    }
  };

  const tagText = winner === undefined ? '' : formatPrice(winner.price);
  const tagWidth = tagText.length * 9 + 18;
  const tagX =
    winner === undefined
      ? 0
      : Math.min(
          Math.max(winner.x - tagWidth / 2, MARGIN.left),
          width - tagWidth - 2,
        );

  return (
    <div
      className="relative"
      ref={ref}
    >
      <svg
        aria-labelledby={titleId}
        className={`block max-w-full touch-pan-y ${active === null ? '' : 'cursor-pointer'}`}
        height={HEIGHT}
        onPointerLeave={() => {
          setActive(null);
        }}
        onPointerMove={(event) => {
          if (event.pointerType === 'mouse') {
            setActive(nearest(event));
          }
        }}
        onPointerUp={open}
        role="img"
        width={width}
      >
        <title id={titleId}>
          {`${options.length} Hetzner servers that can be ordered now, by memory and monthly price`}
        </title>
        {reachable !== undefined && (
          <rect
            fill="var(--raised)"
            height={plotBottom - MARGIN.top + 10}
            opacity="0.45"
            rx="8"
            width={width - MARGIN.right - reachable.left}
            x={reachable.left}
            y={MARGIN.top - 10}
          />
        )}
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
        {labelled.map(({ center, ramGb }) => (
          <text
            fill={ramGb >= need.ram ? 'var(--ink)' : 'var(--muted)'}
            fontSize="12"
            fontWeight={ramGb >= need.ram ? 600 : 400}
            key={ramGb}
            textAnchor="middle"
            x={center}
            y={plotBottom + 20}
          >
            {ramGb}
          </text>
        ))}
        <text
          fill="var(--muted)"
          fontSize="12"
          textAnchor="end"
          x={width - MARGIN.right}
          y={HEIGHT - 6}
        >
          GB of memory
        </text>
        <text
          fill="var(--muted)"
          fontSize="12"
          x="0"
          y="12"
        >
          Price per month
        </text>
        {dots.map(({ option, x, y: top }) => (
          <circle
            cx={x}
            cy={top}
            fill={kindColor(option.kind)}
            key={option.id}
            opacity={meetsNeed(option, need) ? 1 : 0.22}
            r={radius}
            stroke="var(--surface)"
            strokeWidth="0.75"
          />
        ))}
        {active !== null && (
          <circle
            cx={active.x}
            cy={active.y}
            fill="none"
            r={radius + 4}
            stroke="var(--ink)"
            strokeWidth="2"
          />
        )}
        {winner !== undefined && (
          <g className="pointer-events-none">
            <path
              d={`M${winner.x - 6},${winner.y + 15}L${winner.x},${winner.y + 6}L${winner.x + 6},${winner.y + 15}Z`}
              fill="var(--tag)"
            />
            <circle
              cx={winner.x}
              cy={winner.y}
              fill="var(--tag)"
              r={radius + 1.5}
              stroke="var(--tag-ink)"
              strokeWidth="1.5"
            />
            <rect
              fill="var(--tag)"
              height="26"
              rx="3"
              width={tagWidth}
              x={tagX}
              y={winner.y + 14}
            />
            <text
              dominantBaseline="middle"
              fill="var(--tag-ink)"
              fontSize="15"
              fontWeight="800"
              textAnchor="middle"
              x={tagX + tagWidth / 2}
              y={winner.y + 28}
            >
              {tagText}
            </text>
          </g>
        )}
      </svg>
      {active !== null && (
        <div
          className="pointer-events-none absolute z-10 w-max max-w-60 rounded-md border border-line bg-surface px-3 py-2.5 text-sm shadow-xl"
          style={{
            top: Math.max(0, active.y - 40),
            ...(active.x > width / 2
              ? { right: width - active.x + 16 }
              : { left: active.x + 16 }),
          }}
        >
          <p className="font-semibold">{active.option.name}</p>
          <p>
            {active.option.cores !== null &&
              `${active.option.cores} ${active.option.kind === 'Cloud' ? 'vCPU' : 'cores'}, `}
            {active.option.ramGb} GB, {active.option.storage}
          </p>
          <p className="mt-1">
            <strong>{formatPrice(active.price)}</strong> {active.option.kind},{' '}
            {active.option.locations.map(cityOf).join(', ')}
          </p>
        </div>
      )}
    </div>
  );
};
