import { Link } from 'react-router';

import type { RentalOption } from '@/lib/cost.ts';
import type { Need } from '@/lib/market.ts';

import { OptionTable } from './option-table.tsx';
import { Section } from './page.tsx';

// What else is on sale that is at least as large, cheapest first.
export const Alternatives = ({
  need,
  options,
}: {
  need: Need;
  options: RentalOption[];
}) =>
  options.length === 0 ? null : (
    <Section
      aside={
        <Link
          className="text-link"
          to={`/compare?cores=${need.cores}&ram=${need.ram}&disk=${need.disk}&months=${need.months}`}
        >
          Compare them all
        </Link>
      }
      intro="In stock now, at least as large, and cheapest first over a year. A vCPU is less than a full core."
      title="Alternatives of the same size"
    >
      <OptionTable
        months={need.months}
        options={options}
      />
    </Section>
  );
