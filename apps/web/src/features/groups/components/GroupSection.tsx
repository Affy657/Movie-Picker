import { useId, type ReactNode } from 'react';
import styles from './GroupSection.module.css';

export default function GroupSection({
  title,
  actions,
  children,
}: Readonly<{ title: string; actions?: ReactNode; children: ReactNode }>) {
  const headingId = useId();
  const heading = (
    <h2 id={headingId} className={styles.title}>
      {title}
    </h2>
  );
  return (
    <section className={styles.section} aria-labelledby={headingId}>
      {actions ? (
        <div className={styles.head}>
          {heading}
          <div className={styles.actions}>{actions}</div>
        </div>
      ) : (
        heading
      )}
      {children}
    </section>
  );
}
