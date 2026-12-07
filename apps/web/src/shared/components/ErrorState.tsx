import { useEffect, useRef, type ReactNode } from 'react';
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
  const iconRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const icon = iconRef.current;
    if (!icon) return;
    const handleClick = () => tapPopcorn();
    icon.addEventListener('click', handleClick);
    return () => icon.removeEventListener('click', handleClick);
  }, [tapPopcorn]);
  return (
    <PageLayout className={styles.layout}>
      <span ref={iconRef} className={styles.iconWrap} aria-hidden>
        {icon}
      </span>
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
