import type { AuctionServer } from '~/queries/auction.ts';

import type { Guidance } from './guidance.ts';

import { cpuSpec } from '../data/cpus.ts';

export type AuctionFilter = {
  bargain: boolean;
  cores: number;
  cpu: string;
  deal: boolean;
  disk: number;
  // The least number of drives, of any kind.
  drives: number;
  ecc: boolean;
  gpu: boolean;
  location: string;
  max: number;
  ram: number;
  storage: string;
  vendor: string;
};

type Filterable = Partial<Pick<AuctionServer, 'hdd' | 'nvme' | 'sata'>> &
  Pick<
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
  > & {
    // History rows carry the number of drives instead of the drives.
    driveCount?: number;
    guidance?: Guidance | null;
    isBargain?: boolean;
  };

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
  drives: positive(params.get('drives')),
  ecc: params.get('ecc') === '1',
  gpu: params.get('gpu') === '1',
  location: params.get('location') ?? '',
  max: positive(params.get('max')),
  ram: positive(params.get('ram')),
  storage: params.get('storage') ?? '',
  vendor: params.get('vendor') ?? '',
});

const KEYS = [
  'bargain',
  'cores',
  'cpu',
  'deal',
  'disk',
  'drives',
  'ecc',
  'gpu',
  'location',
  'max',
  'ram',
  'storage',
  'vendor',
];

// The same search always gives the same text, whatever else the address held.
export const canonicalQuery = (params: URLSearchParams) =>
  new URLSearchParams(
    KEYS.flatMap((key) => {
      const value = (params.get(key) ?? '').trim();

      return value === '' ? [] : [[key, value]];
    }),
  ).toString();

const STORAGE_NAMES: Record<string, string> = {
  hdd: 'HDD',
  nvme: 'NVMe',
  sata: 'SATA SSD',
};

// A search in words, for lists of saved searches.
export const describeFilter = (
  filter: AuctionFilter,
  cityOf: (location: string) => string,
) => {
  const parts = [
    filter.bargain ? 'Bargains' : '',
    filter.deal ? 'Below its usual price' : '',
    filter.cpu === '' ? filter.vendor.toUpperCase() : `"${filter.cpu}"`,
    filter.ram > 0 ? `${filter.ram} GB memory or more` : '',
    filter.cores > 0 ? `${filter.cores} cores or more` : '',
    filter.disk > 0 ? `${filter.disk} GB storage or more` : '',
    filter.drives > 0 ? `${filter.drives} drives or more` : '',
    STORAGE_NAMES[filter.storage] ?? '',
    filter.ecc ? 'ECC' : '',
    filter.gpu ? 'with GPU' : '',
    filter.location === '' ? '' : cityOf(filter.location),
    filter.max > 0 ? `up to €${filter.max} net` : '',
  ].filter((part) => part !== '');

  return parts.length === 0 ? 'Every new server' : parts.join(', ');
};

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

const driveCount = (server: Filterable) =>
  server.driveCount ??
  (server.hdd?.length ?? 0) +
    (server.nvme?.length ?? 0) +
    (server.sata?.length ?? 0);

// With both asked for, either is enough: they are two ways of being cheap.
const isCheapEnough = (server: Filterable, filter: AuctionFilter) =>
  (!filter.bargain && !filter.deal) ||
  (filter.bargain && server.isBargain === true) ||
  (filter.deal && server.guidance?.verdict === 'good');

export const matchesFilter = (server: Filterable, filter: AuctionFilter) =>
  server.cpu.toLowerCase().includes(filter.cpu) &&
  server.cpu.toLowerCase().startsWith(filter.vendor) &&
  // Without a filter, unknown CPUs stay; with one, they cannot be judged.
  (filter.cores === 0 ||
    (cpuSpec(server.cpuSlug, server.cpuCount)?.cores ?? 0) >= filter.cores) &&
  isCheapEnough(server, filter) &&
  totalStorage(server) >= filter.disk &&
  driveCount(server) >= filter.drives &&
  (!filter.ecc || server.ecc === 1) &&
  (!filter.gpu || server.gpu !== null) &&
  (filter.location === '' || server.location === filter.location) &&
  (filter.max === 0 || server.price <= filter.max) &&
  server.ramGb >= filter.ram &&
  hasStorage(server, filter.storage);
