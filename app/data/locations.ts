export const LOCATIONS: Record<string, { city: string; country: string }> = {
  all: { city: 'All locations', country: '' },
  ash: { city: 'Ashburn', country: 'US' },
  fsn1: { city: 'Falkenstein', country: 'DE' },
  hel1: { city: 'Helsinki', country: 'FI' },
  hil: { city: 'Hillsboro', country: 'US' },
  nbg1: { city: 'Nuremberg', country: 'DE' },
  sin: { city: 'Singapore', country: 'SG' },
};

export const LOCATION_ORDER = ['fsn1', 'nbg1', 'hel1', 'ash', 'hil', 'sin'];

export const cityOf = (location: string) =>
  LOCATIONS[location]?.city ?? location.toUpperCase();

export const byLocation = (a: string, b: string) =>
  LOCATION_ORDER.indexOf(a) - LOCATION_ORDER.indexOf(b);
