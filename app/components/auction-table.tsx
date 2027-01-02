import { Fragment, useState } from 'react';
import { Link } from 'react-router';

import type { JudgedServer } from '~/queries/auction.ts';

import { cpuSpec } from '@/data/cpus.ts';
import { cityOf } from '@/data/locations.ts';
import { totalStorage } from '@/lib/auction-filter.ts';
import { drivesOf } from '@/lib/drives.ts';
import { useStars } from '@/lib/stars.ts';

import type { Selection } from './server-picks.tsx';

import { Age } from './age.tsx';
import { Price, VerdictLabel } from './price.tsx';
import { RangeBar } from './range-bar.tsx';
import { MAX_PICKS } from './server-picks.tsx';
import { Sparkline } from './sparkline.tsx';

const GB_PER_TB = 1_000;
const AT_MEDIAN = 0.5;
const PERCENT = 100;

const StarButton = ({
  isStarred,
  name,
  onToggle,
}: {
  isStarred: boolean;
  name: string;
  onToggle: () => void;
}) => (
  <button
    aria-label={`Star ${name}`}
    aria-pressed={isStarred}
    className="grid size-10 place-items-center rounded-full text-muted hover:bg-raised hover:text-ink aria-pressed:text-soon"
    onClick={onToggle}
    type="button"
  >
    <svg
      aria-hidden="true"
      fill={isStarred ? 'currentColor' : 'none'}
      height="20"
      stroke="currentColor"
      strokeLinejoin="round"
      strokeWidth="1.75"
      viewBox="0 0 24 24"
      width="20"
    >
      <path d="M12 3l2.7 5.8 6.3.7-4.7 4.3 1.3 6.2-5.6-3.1L6.4 20l1.3-6.2L3 9.5l6.3-.7z" />
    </svg>
  </button>
);

const differenceText = (difference: number) => {
  if (Math.abs(difference) < AT_MEDIAN) {
    return 'at the median';
  }

  return `${Math.abs(difference).toFixed(0)}% ${difference < 0 ? 'below' : 'above'}`;
};

const Judgement = ({ server }: { server: JudgedServer }) => {
  const { guidance, isBargain, nextPrice } = server;

  if (isBargain && nextPrice !== null) {
    return (
      <>
        <span className="best font-medium">
          {`Bargain, ${((1 - server.price / nextPrice) * PERCENT).toFixed(0)}% less`}
        </span>
        <span className="mt-1.5 block text-sm text-muted">
          Next comparable:{' '}
          <Price
            ipv4={server.ipv4Price}
            net={nextPrice}
          />
        </span>
      </>
    );
  }

  return guidance === null ? (
    <span className="text-sm text-muted">Too few to compare</span>
  ) : (
    <>
      {guidance.days === null ? (
        <RangeBar
          price={server.price}
          summary={guidance.summary}
          verdict={guidance.verdict}
        />
      ) : (
        <Sparkline
          tone={guidance.verdict}
          values={server.trend}
        />
      )}
      <span className="block whitespace-nowrap text-sm">
        <VerdictLabel verdict={guidance.verdict} />
        <span className="text-muted">
          , {differenceText(guidance.difference)}
        </span>
      </span>
      {server.twin !== null && (
        <span className="mt-1 block whitespace-nowrap text-sm text-muted">
          The same for{' '}
          <Price
            ipv4={server.ipv4Price}
            net={server.twin.price}
          />
        </span>
      )}
    </>
  );
};

const ServerRow = ({
  alike,
  isAlike = false,
  isStarred,
  now,
  onToggle,
  selection,
  server,
}: {
  alike?: { count: number; isOpen: boolean; onToggle: () => void };
  isAlike?: boolean;
  isStarred: boolean;
  now: number;
  onToggle: () => void;
  // Shown on the first of several identical servers.
  selection?: Selection;
  server: JudgedServer;
}) => {
  const storage = totalStorage(server);
  const cpu = cpuSpec(server.cpuSlug, server.cpuCount);
  const { guidance } = server;

  return (
    <tr className={isAlike ? '[&>*]:bg-band' : ''}>
      <td className="w-10">
        <StarButton
          isStarred={isStarred}
          name={`${server.cpu}, server ${server.id}`}
          onToggle={onToggle}
        />
      </td>
      <th
        className="@4xl:min-w-44"
        scope="row"
      >
        <Link
          className="font-semibold hover:underline"
          to={`/auction/${server.id}`}
        >
          {server.cpu}
        </Link>
        <span className="narrow block text-sm text-muted">
          {cpu !== null && `${cpu.cores} cores, ${cpu.year}, `}
          {cityOf(server.location)}
          {server.gpu !== null && `, ${server.gpu}`}
        </span>
        <span className="narrow block text-sm @4xl:hidden">
          {server.ramGb} GB{server.ecc === 1 && ' ECC'}, {drivesOf(server)}
        </span>
        {alike !== undefined && (
          <button
            aria-expanded={alike.isOpen}
            className="text-link mt-1 block text-sm"
            onClick={alike.onToggle}
            type="button"
          >
            {alike.isOpen ? 'Hide the others' : `${alike.count} more like this`}
          </button>
        )}
        <span className="narrow block text-sm @4xl:hidden">
          {server.isBargain ? (
            <span className="font-medium text-cheaper">Bargain</span>
          ) : (
            guidance !== null && <VerdictLabel verdict={guidance.verdict} />
          )}
          {server.isAgeKnown && (
            <span className="text-muted">
              {guidance === null && !server.isBargain ? 'Listed ' : ', listed '}
              <Age
                at={server.firstSeen}
                now={now}
              />{' '}
              ago
            </span>
          )}
        </span>
      </th>
      <td className="whitespace-nowrap @max-4xl:hidden">
        <span className="font-semibold">{server.ramGb} GB</span>
        {server.ecc === 1 && (
          <span className="block text-sm text-muted">ECC</span>
        )}
      </td>
      <td className="narrow min-w-36 @max-4xl:hidden">
        {drivesOf(server)}
        {storage > 0 && (
          <span className="block text-sm text-muted">
            <Price
              ipv4={(server.ipv4Price / storage) * GB_PER_TB}
              net={(server.price / storage) * GB_PER_TB}
            />{' '}
            per TB
          </span>
        )}
      </td>
      <td className="max-w-40 @max-4xl:hidden">
        {server.isAgeKnown ? (
          <Age
            at={server.firstSeen}
            now={now}
          />
        ) : (
          <span className="text-muted">Already listed when tracking began</span>
        )}
      </td>
      <td className="min-w-44 @max-4xl:hidden">
        <Judgement server={server} />
      </td>
      <td className="number whitespace-nowrap">
        <span className="text-lg font-medium">
          <Price
            ipv4={server.ipv4Price}
            net={server.price}
          />
        </span>
        <span className="narrow block text-sm text-muted">
          <Price
            ipv4={server.ipv4Price / server.ramGb}
            net={server.price / server.ramGb}
          />{' '}
          per GB
        </span>
        {selection && (
          <label className="flex items-center justify-end gap-1.5 text-sm text-muted cursor-pointer min-h-7 hover:text-ink">
            <input
              aria-label={`Compare server ${server.id}`}
              checked={selection.ids.includes(server.id)}
              className="accent-(--link)"
              disabled={
                selection.ids.length >= MAX_PICKS &&
                !selection.ids.includes(server.id)
              }
              onChange={() => {
                selection.toggle(server.id);
              }}
              type="checkbox"
            />
            Compare
          </label>
        )}
      </td>
    </tr>
  );
};

export const AuctionTable = ({
  alike,
  now,
  selection,
  servers,
}: {
  alike?: Map<string, JudgedServer[]>;
  now: number;
  // The other servers with the same hardware, by configuration.
  selection?: Selection;
  servers: JudgedServer[];
}) => {
  const { stars, toggle } = useStars();
  const [open, setOpen] = useState(() => new Set<string>());

  return (
    <div className="table-scroll @container">
      <table>
        <thead>
          <tr>
            <th scope="col">
              <span className="sr-only">Star</span>
            </th>
            <th scope="col">Server</th>
            <th
              className="@max-4xl:hidden"
              scope="col"
            >
              Memory
            </th>
            <th
              className="@max-4xl:hidden"
              scope="col"
            >
              Storage
            </th>
            <th
              className="@max-4xl:hidden"
              scope="col"
            >
              Listed for
            </th>
            <th
              className="@max-4xl:hidden"
              scope="col"
            >
              Is it cheap?
            </th>
            <th
              className="number"
              scope="col"
            >
              Per month
            </th>
          </tr>
        </thead>
        <tbody>
          {servers.map((server) => {
            const others = alike?.get(server.configKey) ?? [];
            const isOpen = open.has(server.configKey);

            return (
              <Fragment key={server.id}>
                <ServerRow
                  alike={
                    others.length === 0
                      ? undefined
                      : {
                          count: others.length,
                          isOpen,
                          onToggle: () => {
                            setOpen(
                              open.symmetricDifference(
                                new Set([server.configKey]),
                              ),
                            );
                          },
                        }
                  }
                  isStarred={stars.has(server.id)}
                  now={now}
                  onToggle={() => {
                    toggle(server.id);
                  }}
                  selection={selection}
                  server={server}
                />
                {isOpen &&
                  others.map((other) => (
                    <ServerRow
                      isAlike
                      isStarred={stars.has(other.id)}
                      key={other.id}
                      now={now}
                      onToggle={() => {
                        toggle(other.id);
                      }}
                      selection={selection}
                      server={other}
                    />
                  ))}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
