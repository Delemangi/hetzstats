const LOCALE = 'en-GB';
const MIN_PRICE_FOR_TWO_DECIMALS = 0.1;

const twoDecimals = new Intl.NumberFormat(LOCALE, {
  maximumFractionDigits: 2,
  minimumFractionDigits: 2,
});
const fourDecimals = new Intl.NumberFormat(LOCALE, {
  maximumFractionDigits: 4,
  minimumFractionDigits: 2,
});

export const formatAmount = (value: number) =>
  value !== 0 && Math.abs(value) < MIN_PRICE_FOR_TWO_DECIMALS
    ? fourDecimals.format(value)
    : twoDecimals.format(value);

export const formatPrice = (value: number) => `€${formatAmount(value)}`;

// Up to four decimals whatever the size, for prices per hour.
export const formatExact = (value: number) => `€${fourDecimals.format(value)}`;

const wholeNumber = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 });

// For axes and other places where cents are noise.
export const formatEuro = (value: number) => `€${wholeNumber.format(value)}`;

const GB_PER_TB = 1_000;

export const formatGb = (value: number) =>
  value >= GB_PER_TB
    ? `${Number((value / GB_PER_TB).toFixed(2))} TB`
    : `${value} GB`;

export const formatPercent = (value: number, digits = 0) =>
  `${value.toFixed(digits)}%`;

export const formatSignedPercent = (value: number) =>
  `${value > 0 ? '+' : '−'}${Math.abs(value).toFixed(1)}%`;

// Fixed to UTC, so the server and every browser render the same text.
const dateFormat = new Intl.DateTimeFormat(LOCALE, {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
  year: 'numeric',
});
const dateTimeFormat = new Intl.DateTimeFormat(LOCALE, {
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  month: 'short',
  timeZone: 'UTC',
});

export const formatDate = (at: number) => dateFormat.format(at * 1_000);
export const formatDateTime = (at: number) =>
  `${dateTimeFormat.format(at * 1_000)} UTC`;

const UNITS: Array<[number, string]> = [
  [86_400, 'd'],
  [3_600, 'h'],
  [60, 'min'],
];

// Two most significant units, e.g. `1 d 4 h`.
export const formatDuration = (seconds: number) => {
  let rest = Math.max(0, Math.round(seconds));
  const parts: string[] = [];

  for (const [size, unit] of UNITS) {
    const amount = Math.floor(rest / size);

    if (amount <= 0) {
      continue;
    }

    parts.push(`${amount} ${unit}`);
    rest -= amount * size;
  }

  return parts.slice(0, 2).join(' ') || 'under a minute';
};

const MINUTE = 60;
const HOUR = 3_600;

// Minutes and seconds in the last hour, otherwise hours or days.
export const formatCountdown = (seconds: number) => {
  if (seconds <= 0) {
    return 'due now';
  }

  return seconds < HOUR
    ? `${Math.floor(seconds / MINUTE)}:${String(seconds % MINUTE).padStart(2, '0')}`
    : formatDuration(seconds);
};

// `[4000, 4000, 512]` becomes `2x 4 TB + 512 GB`.
export const formatDrives = (drives: number[]) =>
  [...Map.groupBy(drives, (size) => size)]
    .map(([size, group]) =>
      group.length > 1 ? `${group.length}x ${formatGb(size)}` : formatGb(size),
    )
    .join(' + ');
