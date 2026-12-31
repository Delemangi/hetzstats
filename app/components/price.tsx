import type { Verdict } from '@/lib/guidance.ts';

import { formatAmount, formatPrice } from '@/lib/format.ts';
import { usePrice } from '@/lib/settings.ts';

export const Price = ({ ipv4 = 0, net }: { ipv4?: number; net: number }) => {
  const toShown = usePrice();

  return <span className="num">{formatPrice(toShown(net, ipv4))}</span>;
};

// The one price a page is about, with quieter cents.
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
    <span className="num font-medium leading-none">
      <span className="sr-only">{`€${amount} per month`}</span>
      <span aria-hidden="true">{`€${whole}`}</span>
      <span
        aria-hidden="true"
        className="text-[0.5em] opacity-60"
      >
        {`.${cents}`}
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
    className={`whitespace-nowrap font-medium ${VERDICTS[verdict].className}`}
  >
    {VERDICTS[verdict].text}
  </span>
);
