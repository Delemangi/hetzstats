import type { ComponentProps, ReactNode } from 'react';

import { formatDate } from '@/lib/format.ts';

import { Panel } from './page.tsx';
import { StepChart } from './step-chart.tsx';

const DAY = 86_400;

// A chart over time. A line over a few hours would look like a finding when it
// is only a new recording, so the first day shows the starting date instead.
export const HistoryPanel = ({
  text,
  title,
  ...chart
}: ComponentProps<typeof StepChart> & { text?: ReactNode }) => (
  <Panel
    text={text}
    title={title}
  >
    {chart.to - chart.from < DAY ? (
      <p className="my-auto py-6 text-muted">
        {`Recording began on ${formatDate(chart.from)}. The line appears after the first full day.`}
      </p>
    ) : (
      <StepChart
        {...chart}
        title={title}
      />
    )}
  </Panel>
);
