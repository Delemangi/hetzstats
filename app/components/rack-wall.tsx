import type { MouseEvent } from 'react';

import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';

import type { Need } from '@/lib/market.ts';
import type { Band, Exit, RackUnit } from '@/lib/rack.ts';

import { cityOf } from '@/data/locations.ts';
import { formatDuration, formatEuro } from '@/lib/format.ts';
import { meetsNeed } from '@/lib/market.ts';
import { pastOf, toBands } from '@/lib/rack.ts';
import { usePrice } from '@/lib/settings.ts';

import { Age } from './age.tsx';
import { Price } from './price.tsx';

const HOUR = 3_600;
const CARD_WIDTH = 288;
const CARD_GAP = 8;

const LEGEND: Array<[className: string, text: string]> = [
  ['key key-good', 'Bargain or good price'],
  ['key key-soon', 'Listed in the last hour'],
  ['key key-best', 'Cheapest that fits'],
  ['key key-off', 'Too small, or elsewhere'],
];

const ORDER_NOTE = 'In each cabinet the cheapest server is at the top left.';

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
        {unit.ramGb} GB, {unit.drives}, {cityOf(unit.location)}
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

const bandName = ({ from, to }: Band) => {
  if (from === null) {
    return `under ${formatEuro(to ?? 0)}`;
  }

  return to === null
    ? `${formatEuro(from)} or more`
    : `${formatEuro(from)} to ${formatEuro(to)}`;
};

const countText = (lit: number, total: number) => {
  if (total === 0) {
    return 'none';
  }

  return lit === total ? `${total}` : `${lit} of ${total}`;
};

// An empty cabinet says what was in it lately, and offers an alert when
// nothing on offer is as cheap.
const Past = ({
  alertHref,
  count,
  halfGoneIn,
}: {
  alertHref: null | string;
  count: number;
  halfGoneIn: null | number;
}) => (
  <div className="rack-past">
    {count === 0 ? (
      <p>None in the last 24 hours.</p>
    ) : (
      <p>
        <strong>{count}</strong> came and went in the last 24 hours
        {halfGoneIn !== null && `, half within ${formatDuration(halfGoneIn)}`}.
      </p>
    )}
    {alertHref !== null && count > 0 && (
      <Link
        className="rack-alert"
        to={alertHref}
      >
        Get an alert
      </Link>
    )}
  </div>
);

// The whole auction as a row of cabinets, one per price band, each filled from
// the top left with one sled per server, cheapest first. What does not fit the need goes dark.
export const RackWall = ({
  bestHref,
  exits,
  need,
  now,
  units,
}: {
  bestHref: string | undefined;
  exits: Exit[];
  need: Need;
  now: number;
  units: RackUnit[];
}) => {
  const toShown = usePrice();
  const wallRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<Active | null>(null);
  const [isTouch, setIsTouch] = useState(false);
  const [city, setCity] = useState<null | string>(null);
  const bands = useMemo(
    () => toBands(units, ({ ipv4, price }) => toShown(price, ipv4)),
    [toShown, units],
  );
  const firstFilled = bands.findIndex((band) => band.units.length > 0);
  const pasts = useMemo(
    () =>
      bands.map((band, index) => {
        if (band.units.length > 0) {
          return null;
        }

        // The auction filters by the net price without an address, in whole
        // euros, so the link asks for the most that still shows under the band.
        const address = exits[0]?.ipv4 ?? 0;
        let limit = 0;

        if (band.to !== null && (firstFilled === -1 || index < firstFilled)) {
          limit = Math.floor(band.to);

          while (limit > 0 && toShown(limit, address) >= band.to) {
            limit -= 1;
          }
        }

        return {
          ...pastOf(band, exits, ({ ipv4, price }) => toShown(price, ipv4)),
          alertHref: limit > 0 ? `/auction?max=${limit}` : null,
        };
      }),
    [bands, exits, firstFilled, toShown],
  );
  const cities = useMemo(
    () =>
      [...Map.groupBy(units, ({ location }) => location)].toSorted(
        ([, a], [, b]) => b.length - a.length,
      ),
    [units],
  );
  const isLit = (unit: RackUnit) =>
    meetsNeed(unit, need) && (city === null || unit.location === city);
  const inCity = units.filter(
    ({ location }) => city === null || location === city,
  );
  const lit = inCity.filter((unit) => meetsNeed(unit, need)).length;
  const where = city === null ? '' : ` in ${cityOf(city)}`;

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
    if (
      event.detail === 0 ||
      event.ctrlKey ||
      event.metaKey ||
      active?.unit.id === unit.id
    ) {
      return;
    }

    event.preventDefault();
    setIsTouch(true);
    show(event.currentTarget, unit);
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2">
        <p aria-live="polite">
          <strong className="num text-lg font-medium">{lit}</strong>
          <span className="text-muted">
            {` of ${inCity.length} auction servers${where} fit what you need`}
          </span>
        </p>
        <Link
          className="text-link text-sm"
          to={`/auction?${new URLSearchParams({ cores: String(need.cores), disk: String(need.disk), ram: String(need.ram), ...(city !== null && { location: city }) }).toString()}`}
        >
          View matches as a list
        </Link>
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
        </ul>
      </div>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <button
          aria-pressed={city === null}
          className="chip"
          onClick={() => {
            setCity(null);
          }}
          type="button"
        >
          Everywhere <span className="num text-muted">{units.length}</span>
        </button>
        {cities.map(([location, group]) => (
          <button
            aria-pressed={city === location}
            className="chip"
            key={location}
            onClick={() => {
              setCity(city === location ? null : location);
            }}
            type="button"
          >
            {cityOf(location)}{' '}
            <span className="num text-muted">
              {group.length}
              <span className="max-sm:hidden">
                , from{' '}
                {formatEuro(
                  Math.min(
                    ...group.map(({ ipv4, price }) => toShown(price, ipv4)),
                  ),
                )}
              </span>
            </span>
          </button>
        ))}
        <p className="ms-auto text-sm text-muted max-lg:basis-full">
          {ORDER_NOTE}
        </p>
      </div>
      <div
        className="relative grid gap-1.5 lg:grid-cols-10"
        onMouseLeave={() => {
          setActive(null);
        }}
        ref={wallRef}
      >
        {bands.map((band, index) => (
          <section
            aria-label={bandName(band)}
            className={`cabinet ${band.units.length === 0 && (pasts[index]?.count ?? 0) === 0 ? 'max-lg:hidden' : ''}`}
            key={band.from ?? 0}
          >
            <div className="rack">
              {pasts[index] !== null && pasts[index] !== undefined && (
                <Past {...pasts[index]} />
              )}
              {band.units.map((unit) => (
                <Link
                  aria-label={`${unit.cpu}, ${unit.ramGb} GB, ${formatEuro(toShown(unit.price, unit.ipv4))} per month`}
                  className="unit"
                  data-active={active?.unit.id === unit.id}
                  data-best={bestHref === `/auction/${unit.id}`}
                  data-fits={isLit(unit)}
                  data-soon={
                    unit.listedAt !== null && now - unit.listedAt < HOUR
                  }
                  data-state={
                    unit.isBargain || unit.verdict === 'good' ? 'good' : 'usual'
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
                </Link>
              ))}
            </div>
            <p className="cabinet-label">
              <span className="block whitespace-nowrap">{bandName(band)}</span>
              <span className="num block text-muted">
                {countText(band.units.filter(isLit).length, band.units.length)}
              </span>
            </p>
          </section>
        ))}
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
