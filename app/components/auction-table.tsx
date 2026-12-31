import { Link } from 'react-router';

import type { JudgedServer } from '~/queries/auction.ts';

import { cityOf } from '@/data/locations.ts';
import { totalStorage } from '@/lib/auction-filter.ts';
import { drivesOf } from '@/lib/drives.ts';
import { formatDuration, formatSignedPercent } from '@/lib/format.ts';

import { Price, VerdictLabel } from './price.tsx';

const GB_PER_TB = 1_000;

const nextDropText = (nextDropAt: null | number, now: number) => {
  if (nextDropAt === null) {
    return 'Fixed price';
  }

  return nextDropAt <= now
    ? 'Due now'
    : `in ${formatDuration(nextDropAt - now)}`;
};

export const AuctionTable = ({
  now,
  servers,
}: {
  now: number;
  servers: JudgedServer[];
}) => (
  <div className="table-scroll">
    <table>
      <thead>
        <tr>
          <th scope="col">Server</th>
          <th scope="col">RAM</th>
          <th scope="col">Storage</th>
          <th scope="col">Per month</th>
          <th scope="col">Compared with usual</th>
          <th scope="col">Next price drop</th>
          <th scope="col">Per GB RAM</th>
          <th scope="col">Per TB</th>
          <th scope="col">Location</th>
        </tr>
      </thead>
      <tbody>
        {servers.map((server) => {
          const storage = totalStorage(server);

          return (
            <tr key={server.id}>
              <th scope="row">
                <Link
                  className="text-link narrow text-base font-semibold"
                  to={`/auction/${server.id}`}
                >
                  {server.cpu}
                </Link>
                {server.gpu !== null && (
                  <span className="narrow block">{server.gpu}</span>
                )}
              </th>
              <td className="whitespace-nowrap">
                {server.ramGb} GB{server.ecc === 1 && ' ECC'}
              </td>
              <td className="narrow min-w-36">{drivesOf(server)}</td>
              <td className="font-semibold">
                <Price
                  ipv4={server.ipv4Price}
                  net={server.price}
                />
              </td>
              <td className="whitespace-nowrap">
                {server.guidance === null ? (
                  <span className="text-muted">Too few to compare</span>
                ) : (
                  <>
                    <VerdictLabel verdict={server.guidance.verdict} />
                    <span className="block text-sm text-muted">
                      {Math.abs(server.guidance.difference) < 0.05
                        ? 'at the median'
                        : formatSignedPercent(server.guidance.difference)}
                    </span>
                  </>
                )}
              </td>
              <td className="whitespace-nowrap">
                {nextDropText(server.nextDropAt, now)}
              </td>
              <td>
                <Price
                  ipv4={server.ipv4Price / server.ramGb}
                  net={server.price / server.ramGb}
                />
              </td>
              <td>
                {storage > 0 && (
                  <Price
                    ipv4={(server.ipv4Price / storage) * GB_PER_TB}
                    net={(server.price / storage) * GB_PER_TB}
                  />
                )}
              </td>
              <td className="narrow">{cityOf(server.location)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
);
