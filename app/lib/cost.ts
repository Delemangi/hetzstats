export type RentalOption = {
  cores: null | number;
  diskGb: number;
  href: string;
  id: string;
  ipv4: number;
  kind: 'Auction' | 'Cloud' | 'Dedicated';
  locations: string[];
  monthly: number;
  name: string;
  ramGb: number;
  setup: number;
  storage: string;
};

export const totalCost = (
  option: Pick<RentalOption, 'ipv4' | 'monthly' | 'setup'>,
  months: number,
  hasIpv4: boolean,
) => option.setup + (option.monthly + (hasIpv4 ? option.ipv4 : 0)) * months;
