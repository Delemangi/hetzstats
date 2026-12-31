export type AuctionListing = {
  bandwidth: number;
  cpu: string;
  cpuCount: number;
  datacenter: string;
  ecc: boolean;
  fixed: boolean;
  gpu: null | string;
  hdd: number[];
  id: number;
  inic: boolean;
  ipv4Price: number;
  location: string;
  nextDropAt: null | number;
  nvme: number[];
  price: number;
  priceUsd: number;
  ramGb: number;
  sata: number[];
  setup: number;
};

export type OfferState = {
  available: boolean | null;
  deprecated: boolean;
  location: string;
  priceHourly: null | number;
  priceMonthly: null | number;
  priceMonthlyUsd: null | number;
  recommended: boolean;
  setup: number;
  trafficPrice: null | number;
  trafficTb: null | number;
};

export type ParsedProduct = {
  id: string;
  kind: ProductKind;
  name: string;
  offers: OfferState[];
  specs: ProductSpecs;
};

export type ProductKind = 'addon' | 'cloud' | 'dedicated';

export type ProductSpecs = {
  arch?: string;
  category?: string;
  configurations?: string[];
  cores?: number;
  cpu?: string;
  cpuType?: string;
  diskGb?: number;
  gpu?: null | string;
  ramGb?: number;
  storage?: string;
  threads?: number;
  unit?: string;
  url?: string;
};
