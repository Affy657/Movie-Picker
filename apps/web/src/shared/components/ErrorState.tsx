import type { ReactNode } from 'react';
import PageLayout from '@/shared/components/PageLayout';
import { usePopcornTap } from '@/shared/contexts/PopcornTapContext';
import styles from './ErrorState.module.css';

type ErrorStateProps = {
  icon: ReactNode;
  code?: string;
  title: string;
  message: ReactNode;
  actions: ReactNode;
  footnote?: ReactNode;
  messageRole?: 'alert' | 'status';
};

export default function ErrorState({
  icon,
  code,
  title,
  message,
  actions,
  footnote,
  messageRole,
}: Readonly<ErrorStateProps>) {
  const tapPopcorn = usePopcornTap();
  return (
    <PageLayout className={styles.layout}>
      <button
        type="button"
        className={styles.iconWrap}
        tabIndex={-1}
        aria-hidden
        onClick={() => tapPopcorn()}
      >
        {icon}
      </button>
      {code ? <p className={styles.code}>{code}</p> : null}
      <h1 className={styles.title}>{title}</h1>
      <p className={styles.message} role={messageRole}>
        {message}
      </p>
      <div className={styles.actions}>{actions}</div>
      {footnote ? <p className={styles.footnote}>{footnote}</p> : null}
    </PageLayout>
  );
}
