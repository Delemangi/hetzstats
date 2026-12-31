import type { AuctionServer } from '~/queries/auction.ts';

export type AuctionFilter = {
  cpu: string;
  disk: number;
  ecc: boolean;
  gpu: boolean;
  location: string;
  max: number;
  ram: number;
  storage: string;
};

type Filterable = Pick<
  AuctionServer,
  | 'cpu'
  | 'ecc'
  | 'gpu'
  | 'hddGb'
  | 'location'
  | 'nvmeGb'
  | 'price'
  | 'ramGb'
  | 'sataGb'
>;

const positive = (value: null | string) => {
  const parsed = Number(value);

  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
};

// Reads a filter from a query string. Unknown or broken values are ignored.
export const readFilter = (params: URLSearchParams): AuctionFilter => ({
  cpu: (params.get('cpu') ?? '').trim().toLowerCase(),
  disk: positive(params.get('disk')),
  ecc: params.get('ecc') === '1',
  gpu: params.get('gpu') === '1',
  location: params.get('location') ?? '',
  max: positive(params.get('max')),
  ram: positive(params.get('ram')),
  storage: params.get('storage') ?? '',
});

const hasStorage = (server: Filterable, type: string) => {
  switch (type) {
    case 'hdd':
      return server.hddGb > 0;

    case 'nvme':
      return server.nvmeGb > 0;

    case 'sata':
      return server.sataGb > 0;

    default:
      return true;
  }
};

export const totalStorage = (
  server: Pick<Filterable, 'hddGb' | 'nvmeGb' | 'sataGb'>,
) => server.nvmeGb + server.sataGb + server.hddGb;

export const matchesFilter = (server: Filterable, filter: AuctionFilter) =>
  server.cpu.toLowerCase().includes(filter.cpu) &&
  totalStorage(server) >= filter.disk &&
  (!filter.ecc || server.ecc === 1) &&
  (!filter.gpu || server.gpu !== null) &&
  (filter.location === '' || server.location === filter.location) &&
  (filter.max === 0 || server.price <= filter.max) &&
  server.ramGb >= filter.ram &&
  hasStorage(server, filter.storage);
