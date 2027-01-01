import type { MouseEvent } from 'react';

import { useMemo, useState } from 'react';
import { Link } from 'react-router';

import type { Need } from '@/lib/market.ts';
import type { RackUnit } from '@/lib/rack.ts';

import { cityOf } from '@/data/locations.ts';
import { formatEuro } from '@/lib/format.ts';
import { meetsNeed } from '@/lib/market.ts';
import { toRacks } from '@/lib/rack.ts';
import { usePrice } from '@/lib/settings.ts';

import { Age } from './age.tsx';
import { Price } from './price.tsx';

const MOST_RACKS = 12;
const HOUR = 3_600;
const MOST_BAYS = 5;

const LEGEND: Array<[className: string, text: string]> = [
  ['led led-good', 'Bargain or good price'],
  ['led bg-muted', 'Usual, or too rare to judge'],
  ['led bg-dearer', 'Above usual'],
  ['led led-soon', 'Listed in the last hour'],
];

const Bays = ({ hdd, ssd }: Pick<RackUnit, 'hdd' | 'ssd'>) => (
  <span
    aria-hidden="true"
    className="flex min-w-0 gap-0.5 overflow-hidden"
  >
    {Array.from({ length: Math.min(ssd, MOST_BAYS) }, (_, index) => (
      <span
        className="bay"
        key={`ssd-${index}`}
      />
    ))}
    {Array.from({ length: Math.min(hdd, MOST_BAYS) }, (_, index) => (
      <span
        className="bay bay-hdd"
        key={`hdd-${index}`}
      />
    ))}
  </span>
);

const Readout = ({ now, unit }: { now: number; unit: RackUnit }) => (
  <p className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5">
    <strong className="font-semibold">{unit.cpu}</strong>
    <span className="text-muted">
      {unit.ramGb} GB, {unit.drives}, {cityOf(unit.location)}
    </span>
    <strong className="font-medium">
      <Price
        ipv4={unit.ipv4}
        net={unit.price}
      />
    </strong>
    {unit.isBargain && unit.nextPrice !== null && (
      <span className="text-cheaper">
        Next comparable: <Price net={unit.nextPrice} />
      </span>
    )}
    {!unit.isBargain &&
      unit.difference !== null &&
      Math.abs(unit.difference) >= 1 && (
        <span
          className={unit.verdict === 'good' ? 'text-cheaper' : 'text-muted'}
        >
          {`${Math.abs(unit.difference).toFixed(0)}% ${unit.difference < 0 ? 'below' : 'above'} usual`}
        </span>
      )}
    {unit.listedAt !== null && (
      <span className="text-soon">
        Listed{' '}
        <Age
          at={unit.listedAt}
          now={now}
        />{' '}
        ago
      </span>
    )}
  </p>
);

// The whole auction as server racks. What does not fit the need goes dark.
export const RackWall = ({
  bestHref,
  need,
  now,
  units,
}: {
  bestHref: string | undefined;
  need: Need;
  now: number;
  units: RackUnit[];
}) => {
  const toShown = usePrice();
  const [active, setActive] = useState<null | RackUnit>(null);
  const { height, racks } = useMemo(() => toRacks(units, MOST_RACKS), [units]);

  // On touch screens the first tap only shows what the server is.
  const onTap = (event: MouseEvent, unit: RackUnit) => {
    if (active?.id === unit.id) {
      return;
    }

    event.preventDefault();
    setActive(unit);
  };

  return (
    <div>
      <div className="mb-4 flex min-h-12 flex-wrap items-center text-sm sm:min-h-7">
        {active === null ? (
          <ul className="flex flex-wrap gap-x-5 gap-y-1 text-muted">
            {LEGEND.map(([className, text]) => (
              <li
                className="flex items-center gap-2"
                key={text}
              >
                <span className={className} />
                {text}
              </li>
            ))}
          </ul>
        ) : (
          <Readout
            now={now}
            unit={active}
          />
        )}
      </div>
      <div
        className="grid grid-cols-6 items-end gap-x-1.5 gap-y-4 lg:grid-cols-12"
        onMouseLeave={() => {
          setActive(null);
        }}
      >
        {racks.map(({ count, location, units: group }) => (
          <section
            aria-label={cityOf(location)}
            className="min-w-0"
            key={`${location}-${group[0]?.id}`}
          >
            <p className="mb-1.5 h-5 whitespace-nowrap text-sm max-sm:text-xs">
              {count !== null && (
                <>
                  {cityOf(location)}{' '}
                  <span className="num text-muted">{count}</span>
                </>
              )}
            </p>
            <div className="rack">
              {group.map((unit) => (
                <Link
                  aria-label={`${unit.cpu}, ${unit.ramGb} GB, ${formatEuro(toShown(unit.price, unit.ipv4))} per month`}
                  className="unit"
                  data-active={active?.id === unit.id}
                  data-best={bestHref === `/auction/${unit.id}`}
                  data-fits={meetsNeed(unit, need)}
                  data-soon={
                    unit.listedAt !== null && now - unit.listedAt < HOUR
                  }
                  data-state={
                    unit.isBargain ? 'good' : (unit.verdict ?? 'usual')
                  }
                  key={unit.id}
                  onClick={(event) => {
                    onTap(event, unit);
                  }}
                  onPointerEnter={(event) => {
                    if (event.pointerType === 'mouse') {
                      setActive(unit);
                    }
                  }}
                  // The auction page lists the same servers for keyboards.
                  tabIndex={-1}
                  to={`/auction/${unit.id}`}
                >
                  <span className="unit-lamp" />
                  <Bays
                    hdd={unit.hdd}
                    ssd={unit.ssd}
                  />
                  <span className="unit-price num ms-auto text-xs">
                    {formatEuro(toShown(unit.price, unit.ipv4))}
                  </span>
                </Link>
              ))}
              {Array.from({ length: height - group.length }, (_, index) => (
                <span
                  className="unit unit-empty"
                  key={index}
                />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
};
