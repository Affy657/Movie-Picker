import { useId } from 'react';
import clsx from 'clsx';
import styles from './ProfileStreakFlame.module.css';

const FLAME_PATH =
  'M32 2c0 0 11 13 15 22c4 9 6 15 6 22c0 14-9 25-21 25c-12 0-21-11-21-25c0-8 3-15 8-21c1 5 3 8 6 9c0-10 3-22 7-32z';

interface Props {
  className?: string;
}

export default function ProfileStreakFlame({ className }: Readonly<Props>) {
  const gradientId = `streak-flame-${useId().replaceAll(':', '')}`;

  return (
    <svg
      className={clsx(styles.flame, className)}
      viewBox="0 0 64 80"
      aria-hidden
      focusable="false"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" className={styles.flameBase} />
          <stop offset="45%" className={styles.flameMiddle} />
          <stop offset="100%" className={styles.flameTip} />
        </linearGradient>
      </defs>
      <path d={FLAME_PATH} fill={`url(#${gradientId})`} />
    </svg>
  );
}
