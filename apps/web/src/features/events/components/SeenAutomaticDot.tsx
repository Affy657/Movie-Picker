import clsx from 'clsx';
import StatusDot from '@/shared/components/StatusDot';
import styles from './SeenAutomaticDot.module.css';

export const seenAutomaticAnchorClass = styles.anchor;

export default function SeenAutomaticDot({ corner = false }: Readonly<{ corner?: boolean }>) {
  return (
    <StatusDot
      className={clsx(styles.dot, corner && styles.corner)}
      data-testid="seen-automatic-dot"
    />
  );
}
