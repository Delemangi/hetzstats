import type { SourceName } from './source-health.ts';

// Minutes between polls.
export const SCHEDULE: Record<SourceName, number> = {
  addons: 60,
  auction: 2,
  cloud: 1,
  dedicated: 15,
  tax: 1_440,
};

const MINUTE = 60;
const RETRY_EVERY = 5;

// Whether a source should be read in this minute. Cron triggers can skip a
// minute, so a source that is late is retried without waiting for its slot.
export const isPollDue = (
  every: number,
  now: number,
  lastOkAt: null | number | undefined,
) => {
  const minute = Math.floor(now / MINUTE);

  if (minute % every === 0) {
    return true;
  }

  const isLate =
    typeof lastOkAt !== 'number' || now - lastOkAt >= (every + 1) * MINUTE;

  return isLate && minute % RETRY_EVERY === 0;
};
