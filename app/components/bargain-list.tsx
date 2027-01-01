import { Link } from 'react-router';

import type { JudgedServer } from '~/queries/auction.ts';

import { drivesOf } from '@/lib/drives.ts';

import { Age } from './age.tsx';
import { Price } from './price.tsx';

// Bargains on offer, each with the price of the next server as large.
export const BargainList = ({
  now,
  servers,
}: {
  now: number;
  servers: JudgedServer[];
}) =>
  servers.length === 0 ? (
    <p>No bargain is on offer right now.</p>
  ) : (
    <ol className="divide-y divide-line">
      {servers.map((server) => (
        <li key={server.id}>
          <Link
            className="group grid grid-cols-[1fr_auto] items-center gap-4 py-3"
            to={`/auction/${server.id}`}
          >
            <span className="min-w-0">
              <span className="block truncate font-semibold group-hover:underline">
                {server.cpu}
              </span>
              <span className="narrow block truncate text-sm text-muted">
                {server.ramGb} GB, {drivesOf(server)}
              </span>
              {server.isAgeKnown && (
                <span className="block text-sm text-soon">
                  Listed{' '}
                  <Age
                    at={server.firstSeen}
                    now={now}
                  />{' '}
                  ago
                </span>
              )}
            </span>
            <span className="text-end">
              <span className="best block font-semibold">
                <Price
                  ipv4={server.ipv4Price}
                  net={server.price}
                />
              </span>
              {server.nextPrice !== null && (
                <span className="mt-1 block text-sm text-muted">
                  the next one costs{' '}
                  <Price
                    ipv4={server.ipv4Price}
                    net={server.nextPrice}
                  />
                </span>
              )}
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
