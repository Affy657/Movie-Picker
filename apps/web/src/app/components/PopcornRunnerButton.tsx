import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { useTranslation } from '@/shared/i18n';
import { ErrorBoundary } from '@/shared/components/ErrorBoundary';
import { usePopcornOpen } from '@/shared/contexts/PopcornTapContext';
import styles from './PopcornRunnerButton.module.css';

const PopcornRunner = lazy(() => import('@/features/popcorn/PopcornRunner'));

const LOAD_AHEAD_MARGIN = '200px 0px';

export default function PopcornRunnerButton({ className }: Readonly<{ className?: string }>) {
  const { t } = useTranslation();
  const openGame = usePopcornOpen();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const button = buttonRef.current;
    if (near || !button || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNear(true);
      },
      { rootMargin: LOAD_AHEAD_MARGIN }
    );
    observer.observe(button);
    return () => observer.disconnect();
  }, [near]);

  return (
    <button
      ref={buttonRef}
      type="button"
      className={clsx(styles.runner, className)}
      aria-label={t('footer.popcorn')}
      aria-haspopup="dialog"
      onClick={openGame}
    >
      {near ? (
        <ErrorBoundary fallback={null}>
          <Suspense fallback={null}>
            <PopcornRunner />
          </Suspense>
        </ErrorBoundary>
      ) : null}
    </button>
  );
}
