import { formatDuration } from '@/lib/format.ts';
import { useTimeText } from '@/lib/use-now.ts';

// How long ago something happened, kept up to date.
const DAY = 86_400;

// Older records only know the day a server appeared.
const ageText = (at: number, time: number) => {
  if (at % DAY !== 0) {
    return formatDuration(time - at);
  }

  return time - at < DAY ? 'under 1 d' : `${Math.floor((time - at) / DAY)} d`;
};

export const Age = ({ at, now }: { at: number; now: number }) => (
  <time dateTime={new Date(at * 1_000).toISOString()}>
    {useTimeText(now, (time) => ageText(at, time))}
  </time>
);
