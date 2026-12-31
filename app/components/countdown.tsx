import { formatCountdown } from '@/lib/format.ts';
import { useTimeText } from '@/lib/use-now.ts';

export const Countdown = ({ at, now }: { at: number; now: number }) => (
  <time dateTime={new Date(at * 1_000).toISOString()}>
    {useTimeText(now, (time) => formatCountdown(at - time))}
  </time>
);
