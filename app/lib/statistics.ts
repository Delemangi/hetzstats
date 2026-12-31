// Linear-interpolated quantile of an ascending list.
export const quantile = (sorted: number[], share: number) => {
  if (sorted.length === 0) {
    return NaN;
  }

  const position = (sorted.length - 1) * share;
  const lower = Math.floor(position);
  const low = sorted[lower] ?? NaN;
  const high = sorted[Math.min(lower + 1, sorted.length - 1)] ?? low;

  return low + (high - low) * (position - lower);
};

export const summarize = (values: number[]) => {
  const sorted = values.toSorted((a, b) => a - b);

  return {
    count: sorted.length,
    max: quantile(sorted, 1),
    median: quantile(sorted, 0.5),
    min: quantile(sorted, 0),
    p25: quantile(sorted, 0.25),
    p75: quantile(sorted, 0.75),
  };
};

export type Summary = ReturnType<typeof summarize>;
