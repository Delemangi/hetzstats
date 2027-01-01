import type { CSSProperties } from 'react';

import type { Need } from '@/lib/market.ts';

import { formatGb } from '@/lib/format.ts';

const months = (value: number) => (value === 1 ? '1 month' : `${value} months`);

const PERCENT = 100;

type Control = {
  format: (value: number) => string;
  label: string;
  name: keyof Need;
  steps: number[];
};

const CONTROLS: Control[] = [
  {
    format: String,
    label: 'Cores',
    name: 'cores',
    steps: [1, 2, 4, 6, 8, 12, 16, 24, 32, 48],
  },
  {
    format: formatGb,
    label: 'Memory',
    name: 'ram',
    steps: [1, 2, 4, 8, 16, 32, 64, 128, 256],
  },
  {
    format: formatGb,
    label: 'Storage',
    name: 'disk',
    steps: [20, 100, 250, 500, 1_000, 2_000, 4_000, 8_000, 16_000, 32_000],
  },
  {
    format: months,
    label: 'Rent it for',
    name: 'months',
    steps: [1, 2, 3, 6, 12, 24, 36],
  },
];

// Position of the smallest step that covers a value typed into the address.
const indexOf = (steps: number[], value: number) => {
  const found = steps.findIndex((step) => step >= value);

  return found === -1 ? steps.length - 1 : found;
};

// React's types do not know custom properties.
const filledTo = (share: number) =>
  ({ '--filled': `${share * PERCENT}%` }) as CSSProperties;

export const NeedControls = ({
  className,
  hasTerm = true,
  need,
  onChange,
}: {
  className?: string;
  // How long to rent only matters where setup fees are compared.
  hasTerm?: boolean;
  need: Need;
  onChange: (name: string, value: string) => void;
}) => (
  <div className={className}>
    {CONTROLS.filter(({ name }) => hasTerm || name !== 'months').map(
      ({ format, label, name, steps }) => (
        <label
          className="block"
          key={name}
        >
          <span className="flex items-baseline justify-between gap-3">
            <span className="text-muted">{label}</span>
            <strong className="font-medium">
              {format(need[name])}
              {name !== 'months' && (
                <span className="font-normal text-muted"> or more</span>
              )}
            </strong>
          </span>
          <input
            aria-label={label}
            aria-valuetext={format(need[name])}
            className="slider mt-1"
            max={steps.length - 1}
            min="0"
            onChange={(event) => {
              onChange(name, String(steps[Number(event.target.value)] ?? ''));
            }}
            step="1"
            style={filledTo(indexOf(steps, need[name]) / (steps.length - 1))}
            type="range"
            value={indexOf(steps, need[name])}
          />
        </label>
      ),
    )}
  </div>
);
