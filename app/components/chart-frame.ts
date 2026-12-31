import { useEffect, useRef, useState } from 'react';

const SERVER_WIDTH = 720;

// Charts are drawn at their real width, so text keeps its size on phones.
export const useWidth = () => {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(SERVER_WIDTH);

  useEffect(() => {
    const element = ref.current;

    if (element === null) {
      return undefined;
    }

    const observer = new ResizeObserver(([entry]) => {
      if (entry !== undefined && entry.contentRect.width > 0) {
        setWidth(entry.contentRect.width);
      }
    });

    observer.observe(element);

    return () => {
      observer.disconnect();
    };
  }, []);

  return { ref, width };
};

const TICKS = 4;
const NICE = [1, 2, 2.5, 5, 10];

// Round axis values that cover the range.
export const ticksFor = (min: number, max: number) => {
  const rough = (max - min || Math.abs(max) || 1) / TICKS;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = (NICE.find((nice) => nice * power >= rough) ?? 10) * power;
  const first = Math.floor(min / step);
  const last = Math.ceil(max / step);

  return Array.from(
    { length: last - first + 1 },
    (_, index) => (first + index) * step,
  );
};
