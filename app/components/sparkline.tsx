const WIDTH = 76;
const HEIGHT = 22;
const PAD = 3;
const LEAST_SPAN = 0.2;

const TONES = {
  good: 'var(--cheaper)',
  high: 'var(--dearer)',
  usual: 'var(--muted)',
};

// The lowest price of a configuration over 30 days, ending at today's price.
// The words beside it say the same, so it is hidden from screen readers.
export const Sparkline = ({
  tone,
  values,
}: {
  tone: keyof typeof TONES;
  values: Array<null | number>;
}) => {
  const known = values
    .map((value, index) => ({ index, value }))
    .filter(
      (point): point is { index: number; value: number } =>
        point.value !== null,
    );
  const lowest = Math.min(...known.map(({ value }) => value));
  const highest = Math.max(...known.map(({ value }) => value));
  // A euro or two up and down is no movement: the line only uses its full
  // height once prices differ by a fifth, and sits in the middle until then.
  const span = Math.max(highest - lowest, highest * LEAST_SPAN, 1);
  const low = (highest + lowest - span) / 2;
  const points = known.map(({ index, value }) => ({
    x: PAD + (index / Math.max(values.length - 1, 1)) * (WIDTH - 2 * PAD),
    y: HEIGHT - PAD - ((value - low) / span) * (HEIGHT - 2 * PAD),
  }));
  const last = points.at(-1);

  return last === undefined ? null : (
    <svg
      aria-hidden="true"
      className="inline-block align-middle"
      height={HEIGHT}
      width={WIDTH}
    >
      <polyline
        fill="none"
        points={points
          .map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`)
          .join(' ')}
        stroke="var(--bar)"
        strokeLinejoin="round"
        strokeWidth="1.5"
      />
      <circle
        cx={last.x}
        cy={last.y}
        fill={TONES[tone]}
        r="2.75"
      />
    </svg>
  );
};
