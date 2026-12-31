import { formatDuration } from '@/lib/format.ts';
import { useTimeText } from '@/lib/use-now.ts';

// How long ago something happened, kept up to date.
export const Age = ({ at, now }: { at: number; now: number }) => (
  <time dateTime={new Date(at * 1_000).toISOString()}>
    {useTimeText(now, (time) => formatDuration(time - at))}
  </time>
);
