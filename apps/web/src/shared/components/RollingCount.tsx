import { useLayoutEffect, useRef } from 'react';
import clsx from 'clsx';
import { rollElementIn } from '@/shared/utils/motion';
import styles from './RollingCount.module.css';

export default function RollingCount({
  value,
  className,
}: Readonly<{ value: number; className?: string }>) {
  const valueRef = useRef<HTMLSpanElement>(null);
  const previousRef = useRef(value);

  useLayoutEffect(() => {
    const previous = previousRef.current;
    if (previous === value) return;
    previousRef.current = value;
    rollElementIn(valueRef.current, value > previous ? 'up' : 'down');
  }, [value]);

  return (
    <span className={clsx(styles.root, className)}>
      <span ref={valueRef} className={styles.value}>
        {value}
      </span>
    </span>
  );
}
