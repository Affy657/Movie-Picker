import type { CSSProperties, ReactNode } from 'react';
import clsx from 'clsx';
import styles from './ProgressBar.module.css';

const MIN = 0;
const MAX = 100;

interface ProgressBarProps {
  value: number | null;
  label?: ReactNode;
  tone?: 'success' | 'primary' | 'warning';
  layout?: 'inline' | 'stacked';
  className?: string;
}

export default function ProgressBar({
  value,
  label,
  tone = 'success',
  layout = 'inline',
  className,
}: Readonly<ProgressBarProps>) {
  const filled = value === null ? null : Math.min(MAX, Math.max(MIN, value));
  const stacked = layout === 'stacked';
  return (
    <span className={clsx(styles.root, stacked && styles.stacked, className)}>
      {stacked && label !== undefined && <span className={styles.label}>{label}</span>}
      <span className={styles.track} aria-hidden="true">
        <span
          className={clsx(
            styles.fill,
            tone === 'primary' && styles.primary,
            tone === 'warning' && styles.warning,
            filled === null && styles.indeterminate
          )}
          style={
            filled === null ? undefined : ({ '--progress-value': `${filled}%` } as CSSProperties)
          }
        />
      </span>
      {!stacked && label !== undefined && <span className={styles.label}>{label}</span>}
    </span>
  );
}
