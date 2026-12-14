import { useLayoutEffect, useRef } from 'react';
import { motionAllowed } from '@/shared/utils/motion';

const COUNT_UP_MS = 700;

function easeOutCubic(progress: number): number {
  return 1 - (1 - progress) ** 3;
}

export default function CountUp({
  value,
  format,
}: Readonly<{ value: number; format: (value: number) => string }>) {
  const shownRef = useRef<HTMLSpanElement>(null);
  const formatRef = useRef(format);

  useLayoutEffect(() => {
    formatRef.current = format;
  });

  useLayoutEffect(() => {
    const shown = shownRef.current?.firstChild;
    if (!shown || value <= 0 || !motionAllowed()) return;
    let start: number | null = null;
    let frame = 0;
    const step = (now: number) => {
      start ??= now;
      const progress = Math.min(1, (now - start) / COUNT_UP_MS);
      shown.nodeValue = formatRef.current(Math.round(value * easeOutCubic(progress)));
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    shown.nodeValue = formatRef.current(0);
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return <span ref={shownRef}>{format(value)}</span>;
}
