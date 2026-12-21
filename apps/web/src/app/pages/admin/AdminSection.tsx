import { useId, type ReactNode } from 'react';
import styles from './AdminPage.module.css';

type AdminSectionProps = {
  title: string;
  badge?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
};

export default function AdminSection({
  title,
  badge,
  aside,
  children,
}: Readonly<AdminSectionProps>) {
  const titleId = useId();
  return (
    <section className={styles.section} aria-labelledby={titleId}>
      <div className={styles.sectionHead}>
        <h2 id={titleId} className={styles.sectionTitle}>
          {title}
          {badge}
        </h2>
        {aside ? <div className={styles.sectionAside}>{aside}</div> : null}
      </div>
      {children}
    </section>
  );
}
