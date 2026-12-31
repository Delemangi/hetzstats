import type { AuctionServer } from '~/queries/auction.ts';

import type { Guidance } from './guidance.ts';

import { cpuSpec } from '../data/cpus.ts';

export type AuctionFilter = {
  bargain: boolean;
  cores: number;
  cpu: string;
  deal: boolean;
  disk: number;
  ecc: boolean;
  gpu: boolean;
  location: string;
  max: number;
  ram: number;
  storage: string;
  vendor: string;
};

type Filterable = Pick<
  AuctionServer,
  | 'cpu'
  | 'cpuCount'
  | 'cpuSlug'
  | 'ecc'
  | 'gpu'
  | 'hddGb'
  | 'location'
  | 'nvmeGb'
  | 'price'
  | 'ramGb'
  | 'sataGb'
> & { guidance?: Guidance | null; isBargain?: boolean };

const positive = (value: null | string) => {
  const parsed = Number(value);

  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
};

// Reads a filter from a query string. Unknown or broken values are ignored.
export const readFilter = (params: URLSearchParams): AuctionFilter => ({
  bargain: params.get('bargain') === '1',
  cores: positive(params.get('cores')),
  cpu: (params.get('cpu') ?? '').trim().toLowerCase(),
  deal: params.get('deal') === '1',
  disk: positive(params.get('disk')),
  ecc: params.get('ecc') === '1',
  gpu: params.get('gpu') === '1',
  location: params.get('location') ?? '',
  max: positive(params.get('max')),
  ram: positive(params.get('ram')),
  storage: params.get('storage') ?? '',
  vendor: params.get('vendor') ?? '',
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

const isCheapEnough = (server: Filterable, filter: AuctionFilter) =>
  server.isBargain === true ||
  (!filter.bargain && (!filter.deal || server.guidance?.verdict === 'good'));

export const matchesFilter = (server: Filterable, filter: AuctionFilter) =>
  server.cpu.toLowerCase().includes(filter.cpu) &&
  server.cpu.toLowerCase().startsWith(filter.vendor) &&
  // Without a filter, unknown CPUs stay; with one, they cannot be judged.
  (filter.cores === 0 ||
    (cpuSpec(server.cpuSlug, server.cpuCount)?.cores ?? 0) >= filter.cores) &&
  isCheapEnough(server, filter) &&
  totalStorage(server) >= filter.disk &&
  (!filter.ecc || server.ecc === 1) &&
  (!filter.gpu || server.gpu !== null) &&
  (filter.location === '' || server.location === filter.location) &&
  (filter.max === 0 || server.price <= filter.max) &&
  server.ramGb >= filter.ram &&
  hasStorage(server, filter.storage);
