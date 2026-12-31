export type Point = { at: number; value: null | number };

// Share of the period (0 to 1) in which a 0/1 series was 1.
export const shareOfTime = (points: Point[], from: number, to: number) => {
  const sorted = points.toSorted((a, b) => a.at - b.at);
  const start = Math.max(from, sorted[0]?.at ?? to);
  let active = 0;

  for (const [index, point] of sorted.entries()) {
    const begin = Math.max(point.at, start);
    const end = Math.min(sorted[index + 1]?.at ?? to, to);

    if (point.value === 1 && end > begin) {
      active += end - begin;
    }
  }

  return to > start ? active / (to - start) : null;
};

// Merges series that are identical, so equal prices share one line.
export const mergeSeries = (
  series: Array<{ location: string; points: Point[] }>,
) => {
  const merged = new Map<string, { locations: string[]; points: Point[] }>();

  for (const { location, points } of series) {
    const key = JSON.stringify(points.map(({ at, value }) => [at, value]));
    const group = merged.get(key);

    if (group === undefined) {
      merged.set(key, { locations: [location], points });
    } else {
      group.locations.push(location);
    }
  }

  return merged.values().toArray();
};
