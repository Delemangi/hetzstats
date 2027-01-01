import type { MouseEvent } from 'react';

import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';

import type { Need } from '@/lib/market.ts';
import type { Rack, RackUnit } from '@/lib/rack.ts';

import { cityOf } from '@/data/locations.ts';
import { formatEuro } from '@/lib/format.ts';
import { meetsNeed } from '@/lib/market.ts';
import { toRacks } from '@/lib/rack.ts';
import { usePrice } from '@/lib/settings.ts';

import { Age } from './age.tsx';
import { Price } from './price.tsx';

const MOST_RACKS = 12;
const HOUR = 3_600;
const CARD_WIDTH = 288;
const CARD_GAP = 8;
// From here a price fills the slot, and the memory has to go.
const LONG_PRICE = 1_000;

// Tailwind only ships classes it can read whole.
const COLUMNS = [
  '',
  'lg:grid-cols-1',
  'lg:grid-cols-2',
  'lg:grid-cols-3',
  'lg:grid-cols-4',
  'lg:grid-cols-5',
  'lg:grid-cols-6',
  'lg:grid-cols-7',
  'lg:grid-cols-8',
  'lg:grid-cols-9',
  'lg:grid-cols-10',
  'lg:grid-cols-11',
  'lg:grid-cols-12',
];

const LEGEND: Array<[className: string, text: string]> = [
  ['key key-good', 'Bargain or good price'],
  ['key key-soon', 'Listed in the last hour'],
  ['key key-best', 'Cheapest that fits'],
  ['key key-off', 'Too small for what you need'],
];

type Active = { left: number; top: number; unit: RackUnit };

const standingOf = (unit: RackUnit): [className: string, text: string] => {
  if (unit.isBargain) {
    return ['text-cheaper', 'Bargain'];
  }

  if (unit.verdict === 'good') {
    return ['text-cheaper', 'Good price'];
  }

  if (unit.verdict === 'high') {
    return ['text-dearer', 'Above its usual price'];
  }

  return [
    'text-muted',
    unit.verdict === null ? 'Too rare to judge' : 'Usual price',
  ];
};

// What a slot stands for, shown next to it.
const Card = ({
  active,
  isTouch,
  now,
}: {
  active: Active;
  isTouch: boolean;
  now: number;
}) => {
  const { unit } = active;
  const [tone, standing] = standingOf(unit);

  return (
    <div
      className="rack-card"
      style={{ left: active.left, top: active.top, width: CARD_WIDTH }}
    >
      <p className="flex items-baseline justify-between gap-3">
        <strong className="min-w-0 truncate font-semibold">{unit.cpu}</strong>
        <strong className="num shrink-0 text-lg font-medium">
          <Price
            ipv4={unit.ipv4}
            net={unit.price}
          />
        </strong>
      </p>
      <p className="mt-0.5 text-sm text-muted">
        {unit.cores !== null && `${unit.cores} cores, `}
        {unit.ramGb} GB, {unit.drives}
      </p>
      <p className="mt-2 text-sm">
        <span className={`font-semibold ${tone}`}>{standing}</span>
        {unit.isBargain && unit.nextPrice !== null && (
          <>
            , the next comparable costs <Price net={unit.nextPrice} />
          </>
        )}
        {!unit.isBargain &&
          unit.difference !== null &&
          Math.abs(unit.difference) >= 1 &&
          `, ${Math.abs(unit.difference).toFixed(0)}% ${unit.difference < 0 ? 'below' : 'above'}`}
      </p>
      {unit.listedAt !== null && (
        <p className="text-sm text-muted">
          Listed{' '}
          <Age
            at={unit.listedAt}
            now={now}
          />{' '}
          ago
        </p>
      )}
      {isTouch && (
        <p className="mt-2 text-sm text-muted">Tap it again to open it.</p>
      )}
    </div>
  );
};

// The whole auction as server racks, one cabinet row per location. What does
// not fit the need goes dark.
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
  const wallRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<Active | null>(null);
  const [isTouch, setIsTouch] = useState(false);
  const { height, racks } = useMemo(() => toRacks(units, MOST_RACKS), [units]);
  const rooms = useMemo(
    () => [...Map.groupBy(racks, ({ location }: Rack) => location)],
    [racks],
  );
  const fitting = units.filter((unit) => meetsNeed(unit, need)).length;

  const show = (element: HTMLElement, unit: RackUnit) => {
    const frame = wallRef.current?.getBoundingClientRect();

    if (frame === undefined) {
      return;
    }

    const slot = element.getBoundingClientRect();

    setActive({
      left: Math.max(
        0,
        Math.min(
          slot.left - frame.left + slot.width / 2 - CARD_WIDTH / 2,
          frame.width - CARD_WIDTH,
        ),
      ),
      top: slot.bottom - frame.top + CARD_GAP,
      unit,
    });
  };

  // On touch screens the first tap only shows what the server is.
  const onTap = (event: MouseEvent<HTMLElement>, unit: RackUnit) => {
    if (active?.unit.id === unit.id) {
      return;
    }

    event.preventDefault();
    setIsTouch(true);
    show(event.currentTarget, unit);
  };

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2">
        <p aria-live="polite">
          <strong className="num text-lg font-medium">{fitting}</strong>
          <span className="text-muted">
            {` of ${units.length} auction servers fit what you need`}
          </span>
        </p>
        <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
          {LEGEND.map(([className, text]) => (
            <li
              className="flex items-center gap-2"
              key={text}
            >
              <span className={className} />
              {text}
            </li>
          ))}
          <li className="max-lg:hidden">
            <span className="num text-xs">64</span> is GB of memory
          </li>
        </ul>
      </div>
      <div
        className="relative flex flex-wrap gap-x-5 gap-y-7"
        onMouseLeave={() => {
          setActive(null);
        }}
        ref={wallRef}
      >
        {rooms.map(([location, group]) => {
          const all = group.flatMap(({ units: inRack }) => inRack);

          return (
            <section
              aria-label={cityOf(location)}
              className="min-w-0 max-lg:basis-full lg:basis-0"
              key={location}
              style={{ flexGrow: group.length }}
            >
              <h3 className="mb-2 text-base leading-tight">
                {cityOf(location)}{' '}
                <span className="num font-normal text-muted">{all.length}</span>
                <span className="block text-sm font-normal text-muted">
                  from{' '}
                  {formatEuro(
                    Math.min(
                      ...all.map(({ ipv4, price }) => toShown(price, ipv4)),
                    ),
                  )}
                </span>
              </h3>
              <div
                className={`grid grid-cols-4 items-start gap-1.5 sm:grid-cols-6 ${COLUMNS[group.length] ?? ''}`}
              >
                {group.map(({ units: inRack }) => (
                  <div
                    className="rack"
                    key={inRack[0]?.id}
                  >
                    {inRack.map((unit) => (
                      <Link
                        aria-label={`${unit.cpu}, ${unit.ramGb} GB, ${formatEuro(toShown(unit.price, unit.ipv4))} per month`}
                        className="unit"
                        data-active={active?.unit.id === unit.id}
                        data-best={bestHref === `/auction/${unit.id}`}
                        data-fits={meetsNeed(unit, need)}
                        data-long={toShown(unit.price, unit.ipv4) >= LONG_PRICE}
                        data-soon={
                          unit.listedAt !== null && now - unit.listedAt < HOUR
                        }
                        data-state={
                          unit.isBargain || unit.verdict === 'good'
                            ? 'good'
                            : 'usual'
                        }
                        key={unit.id}
                        onClick={(event) => {
                          onTap(event, unit);
                        }}
                        onPointerEnter={(event) => {
                          if (event.pointerType !== 'mouse') {
                            return;
                          }

                          setIsTouch(false);
                          show(event.currentTarget, unit);
                        }}
                        // The auction page lists the same servers for keyboards.
                        tabIndex={-1}
                        to={`/auction/${unit.id}`}
                      >
                        <span className="unit-lamp" />
                        <span className="unit-size num">{unit.ramGb}</span>
                        <span className="unit-price num">
                          {formatEuro(toShown(unit.price, unit.ipv4))}
                        </span>
                      </Link>
                    ))}
                    {Array.from(
                      { length: height - inRack.length },
                      (_, index) => (
                        <span
                          className="unit unit-empty"
                          key={index}
                        />
                      ),
                    )}
                  </div>
                ))}
              </div>
            </section>
          );
        })}
        {active !== null && (
          <Card
            active={active}
            isTouch={isTouch}
            now={now}
          />
        )}
      </div>
    </div>
  );
};
