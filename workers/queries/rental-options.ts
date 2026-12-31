import type { RentalOption } from '../../app/lib/cost.ts';
import type { Database } from '../db/client.ts';
import type { AuctionServer } from './auction.ts';
import type { ProductWithOffers } from './products.ts';

import { cpuSpec } from '../../app/data/cpus.ts';
import { drivesOf } from '../../app/lib/drives.ts';
import { formatGb } from '../../app/lib/format.ts';
import { loadAuction } from './auction.ts';
import { loadProducts } from './products.ts';

const CLOUD_IPV4 = 0.5;
const DEDICATED_IPV4 = 1.7;

// Everything that can be ordered now, in one shape for comparison.
export const toRentalOptions = ({
  auction,
  cloud,
  dedicated,
}: {
  auction: AuctionServer[];
  cloud: ProductWithOffers[];
  dedicated: ProductWithOffers[];
}): RentalOption[] => {
  const fromProducts = (
    products: ProductWithOffers[],
    kind: 'Cloud' | 'Dedicated',
    ipv4: number,
  ) =>
    products.flatMap(({ id, name, offers, specs }) =>
      [
        // Locations with the same price are one choice for the buyer.
        ...Map.groupBy(
          offers.filter(
            ({ available, priceMonthly }) =>
              available === 1 && priceMonthly !== null,
          ),
          ({ priceMonthly, setup }) => `${priceMonthly}|${setup}`,
        ),
      ].flatMap(([key, group]): RentalOption[] => {
        const [first] = group;

        return first === undefined
          ? []
          : [
              {
                cores: specs.cores ?? null,
                diskGb: specs.diskGb ?? 0,
                href: `/${id.replace(':', '/')}`,
                id: `${id}|${key}`,
                ipv4,
                kind,
                locations: group.map(({ location }) => location),
                monthly: first.priceMonthly ?? 0,
                name,
                ramGb: specs.ramGb ?? 0,
                setup: first.setup,
                storage: specs.storage ?? formatGb(specs.diskGb ?? 0),
              },
            ];
      }),
    );

  return [
    ...fromProducts(cloud, 'Cloud', CLOUD_IPV4),
    ...fromProducts(dedicated, 'Dedicated', DEDICATED_IPV4),
    ...auction.map((server): RentalOption => ({
      cores: cpuSpec(server.cpuSlug, server.cpuCount)?.cores ?? null,
      diskGb: server.nvmeGb + server.sataGb + server.hddGb,
      href: `/auction/${server.id}`,
      id: String(server.id),
      ipv4: server.ipv4Price,
      kind: 'Auction',
      locations: [server.location],
      monthly: server.price,
      name: server.cpu,
      ramGb: server.ramGb,
      setup: server.setup,
      storage: drivesOf(server),
    })),
  ];
};

export const loadRentalOptions = async (
  database: Database,
  now: number,
): Promise<RentalOption[]> => {
  const [cloud, dedicated, auction] = await Promise.all([
    loadProducts(database, 'cloud'),
    loadProducts(database, 'dedicated'),
    loadAuction(database, now),
  ]);

  return toRentalOptions({ auction, cloud, dedicated });
};
