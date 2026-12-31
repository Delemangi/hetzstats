import type { Verdict } from '@/lib/guidance.ts';

import { formatAmount, formatPrice } from '@/lib/format.ts';
import { usePrice } from '@/lib/settings.ts';

export const Price = ({ ipv4 = 0, net }: { ipv4?: number; net: number }) => {
  const toShown = usePrice();

  return <>{formatPrice(toShown(net, ipv4))}</>;
};

// Raised cents, as on a shop's shelf label.
export const PriceFigure = ({
  ipv4 = 0,
  net,
}: {
  ipv4?: number;
  net: number;
}) => {
  const toShown = usePrice();
  const amount = formatAmount(toShown(net, ipv4));
  const [whole, cents] = amount.split('.', 2);

  return (
    <span className="narrow inline-flex items-start font-extrabold leading-none tracking-tight">
      <span className="sr-only">{`€${amount} per month`}</span>
      <span aria-hidden="true">{whole}</span>
      <span
        aria-hidden="true"
        className="ms-0.5 mt-[0.08em] text-[0.45em] font-bold leading-none"
      >
        {cents}
      </span>
      <span
        aria-hidden="true"
        className="ms-1 mt-[0.08em] text-[0.45em] font-semibold leading-none"
      >
        €
      </span>
    </span>
  );
};

const VERDICTS: Record<Verdict, { className: string; text: string }> = {
  good: { className: 'text-cheaper', text: 'Good price' },
  high: { className: 'text-dearer', text: 'Above usual' },
  usual: { className: 'text-muted', text: 'Usual price' },
};

export const VerdictLabel = ({ verdict }: { verdict: Verdict }) => (
  <span
    className={`whitespace-nowrap font-semibold ${VERDICTS[verdict].className}`}
  >
    {VERDICTS[verdict].text}
  </span>
);
