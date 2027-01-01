import { Link } from 'react-router';

import type { RentalOption } from '@/lib/cost.ts';

import { cityOf } from '@/data/locations.ts';
import { totalCost } from '@/lib/cost.ts';
import { kindColor } from '@/lib/market.ts';
import { useSettings } from '@/lib/settings.ts';

import { Price } from './price.tsx';

const PERCENT = 100;

// Servers of any kind, with what they cost in total over a rental.
export const OptionTable = ({
  months,
  more,
  options,
}: {
  months: number;
  // How many similar servers each row stands for, by id.
  more?: Map<string, number>;
  options: RentalOption[];
}) => {
  const { settings } = useSettings();
  const highest = Math.max(
    ...options.map((option) => totalCost(option, months, settings.hasIpv4)),
    1,
  );

  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th scope="col">Server</th>
            <th
              className="max-md:hidden"
              scope="col"
            >
              Cores
            </th>
            <th
              className="max-md:hidden"
              scope="col"
            >
              Memory
            </th>
            <th
              className="max-md:hidden"
              scope="col"
            >
              Storage
            </th>
            <th
              className="max-md:hidden"
              scope="col"
            >
              Per month
            </th>
            <th
              className="max-md:hidden"
              scope="col"
            >
              Setup
            </th>
            <th scope="col">
              {months === 1 ? 'Total, 1 month' : `Total, ${months} months`}
            </th>
            <th
              className="max-md:hidden"
              scope="col"
            >
              Location
            </th>
          </tr>
        </thead>
        <tbody>
          {options.map((option) => (
            <tr key={option.id}>
              <th scope="row">
                <Link
                  className="font-semibold hover:underline"
                  to={option.href}
                >
                  {option.name}
                </Link>
                <span className="narrow flex items-center gap-1.5 text-sm text-muted">
                  <span
                    className="size-2 rounded-full"
                    style={{ background: kindColor(option.kind) }}
                  />
                  {option.kind}
                  {(more?.get(option.id) ?? 0) > 0 &&
                    `, ${more?.get(option.id)} more like it, none cheaper`}
                </span>
                <span className="narrow block text-sm md:hidden">
                  {option.cores ?? '?'}{' '}
                  {option.kind === 'Cloud' ? 'vCPU' : 'cores'}, {option.ramGb}{' '}
                  GB, {option.storage},{' '}
                  {option.locations.map(cityOf).join(', ')}
                </span>
              </th>
              <td className="whitespace-nowrap max-md:hidden">
                {option.cores ?? 'Not known'}
                {option.kind === 'Cloud' && ' vCPU'}
              </td>
              <td className="whitespace-nowrap max-md:hidden">
                {option.ramGb} GB
              </td>
              <td className="narrow min-w-32 max-md:hidden">
                {option.storage}
              </td>
              <td className="max-md:hidden">
                <Price
                  ipv4={option.ipv4}
                  net={option.monthly}
                />
              </td>
              <td className="max-md:hidden">
                <Price net={option.setup} />
              </td>
              <td className="min-w-40">
                <span
                  className="block h-1.5 rounded-full"
                  style={{
                    background: kindColor(option.kind),
                    width: `${(totalCost(option, months, settings.hasIpv4) / highest) * PERCENT}%`,
                  }}
                />
                <strong className="narrow mt-1 block text-lg">
                  <Price net={totalCost(option, months, settings.hasIpv4)} />
                </strong>
              </td>
              <td className="narrow max-md:hidden">
                {option.locations.map(cityOf).join(', ')}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
