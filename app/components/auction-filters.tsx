import type { AuctionFilter } from '@/lib/auction-filter.ts';
import type { JudgedServer } from '~/queries/auction.ts';

import { cityOf } from '@/data/locations.ts';
import { matchesFilter } from '@/lib/auction-filter.ts';
import { compareText } from '@/lib/collator.ts';
import { formatGb } from '@/lib/format.ts';

type Choice = [value: string, label: string];

const RAM = [32, 64, 128, 256, 512];
const CORES = [4, 6, 8, 12, 16, 24, 32];
const DISK = [1_000, 2_000, 4_000, 8_000, 16_000, 32_000, 64_000];
const DRIVE_COUNTS = [2, 4, 6, 8, 10];
const DRIVES: Choice[] = [
  ['nvme', 'NVMe'],
  ['sata', 'SATA SSD'],
  ['hdd', 'HDD'],
];
const VENDORS: Choice[] = [
  ['amd', 'AMD'],
  ['intel', 'Intel'],
];
const CHECKS: Array<[name: 'bargain' | 'deal' | 'ecc' | 'gpu', label: string]> =
  [
    ['bargain', 'Bargains'],
    ['deal', 'Below its usual price'],
    ['ecc', 'ECC memory'],
    ['gpu', 'With GPU'],
  ];

const atLeast = (
  steps: number[],
  format: (value: number) => string,
): Choice[] => steps.map((step) => [String(step), `${format(step)}+`]);

const ChipGroup = ({
  choices,
  countOf,
  label,
  onChange,
  value,
}: {
  choices: Choice[];
  countOf: (value: string) => number;
  label: string;
  onChange: (value: string) => void;
  value: string;
}) =>
  // A group with nothing left to choose would be a bare heading.
  choices.every(
    ([choice]) => countOf(choice) === 0 && value !== choice,
  ) ? null : (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {choices.map(([choice, text]) => {
          const count = countOf(choice);
          const isActive = value === choice;

          return count === 0 && !isActive ? null : (
            <button
              aria-pressed={isActive}
              className="chip text-sm"
              key={choice}
              onClick={() => {
                onChange(isActive ? '' : choice);
              }}
              type="button"
            >
              {text} <span className="opacity-75">{count}</span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );

export const AuctionFilters = ({
  filter,
  onChange,
  params,
  servers,
}: {
  filter: AuctionFilter;
  onChange: (name: string, value: string) => void;
  params: URLSearchParams;
  servers: JudgedServer[];
}) => {
  // How many servers each choice would leave, with the other filters kept.
  const countWith = (change: Partial<AuctionFilter>) =>
    servers.filter((server) => matchesFilter(server, { ...filter, ...change }))
      .length;
  const locations = [...new Set(servers.map(({ location }) => location))]
    .toSorted((a, b) => compareText(cityOf(a), cityOf(b)))
    .map((location): Choice => [location, cityOf(location)]);
  const text = (name: string) => params.get(name) ?? '';
  const setter = (name: string) => (value: string) => {
    onChange(name, value);
  };

  return (
    <div className="space-y-6">
      <label className="block">
        <span className="mb-2 block text-sm font-semibold">CPU</span>
        <input
          className="field w-full"
          onChange={(event) => {
            onChange('cpu', event.target.value);
          }}
          placeholder="Ryzen, i7-8700"
          type="search"
          value={text('cpu')}
        />
      </label>
      <fieldset className="space-y-1">
        <legend className="sr-only">Only show</legend>
        {CHECKS.map(([name, label]) => (
          <label
            className="flex min-h-9 cursor-pointer items-center gap-2.5"
            key={name}
          >
            <input
              checked={filter[name]}
              className="size-4 accent-(--link)"
              onChange={(event) => {
                onChange(name, event.target.checked ? '1' : '');
              }}
              type="checkbox"
            />
            <span>{label}</span>
            <span className="ms-auto text-sm text-muted">
              {countWith({ [name]: true })}
            </span>
          </label>
        ))}
      </fieldset>
      <ChipGroup
        choices={atLeast(RAM, formatGb)}
        countOf={(value) => countWith({ ram: Number(value) })}
        label="Memory"
        onChange={setter('ram')}
        value={text('ram')}
      />
      <ChipGroup
        choices={atLeast(CORES, String)}
        countOf={(value) => countWith({ cores: Number(value) })}
        label="Cores"
        onChange={setter('cores')}
        value={text('cores')}
      />
      <ChipGroup
        choices={atLeast(DISK, formatGb)}
        countOf={(value) => countWith({ disk: Number(value) })}
        label="Total storage"
        onChange={setter('disk')}
        value={text('disk')}
      />
      <ChipGroup
        choices={atLeast(DRIVE_COUNTS, String)}
        countOf={(value) => countWith({ drives: Number(value) })}
        label="Number of drives"
        onChange={setter('drives')}
        value={text('drives')}
      />
      <ChipGroup
        choices={DRIVES}
        countOf={(value) => countWith({ storage: value })}
        label="Drive type"
        onChange={setter('storage')}
        value={text('storage')}
      />
      <ChipGroup
        choices={VENDORS}
        countOf={(value) => countWith({ vendor: value })}
        label="CPU maker"
        onChange={setter('vendor')}
        value={text('vendor')}
      />
      <ChipGroup
        choices={locations}
        countOf={(value) => countWith({ location: value })}
        label="Location"
        onChange={setter('location')}
        value={text('location')}
      />
      <label className="block">
        <span className="mb-2 block text-sm font-semibold">
          Net price up to
        </span>
        <input
          className="field w-full"
          min="0"
          onChange={(event) => {
            onChange('max', event.target.value);
          }}
          placeholder="€ per month"
          type="number"
          value={text('max')}
        />
      </label>
    </div>
  );
};
