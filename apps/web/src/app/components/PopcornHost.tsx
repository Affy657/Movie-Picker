import { lazy, Suspense, useCallback, useState, type ReactNode } from 'react';
import { ErrorBoundary } from '@/shared/components/ErrorBoundary';
import { createRapidTapCounter, PopcornTapContext } from '@/shared/contexts/PopcornTapContext';

const PopcornDialog = lazy(() => import('@/features/popcorn/PopcornDialog'));

export default function PopcornHost({ children }: Readonly<{ children: ReactNode }>) {
  const [open, setOpen] = useState(false);
  const [round, setRound] = useState(0);
  const [counter] = useState(createRapidTapCounter);
  const close = useCallback(() => setOpen(false), []);
  const tap = useCallback(() => {
    if (!counter.tap(performance.now())) return false;
    setOpen(true);
    setRound((current) => current + 1);
    return true;
  }, [counter]);

  return (
    <PopcornTapContext.Provider value={tap}>
      {children}
      {open ? (
        <ErrorBoundary key={round} fallback={null}>
          <Suspense fallback={null}>
            <PopcornDialog onClose={close} />
          </Suspense>
        </ErrorBoundary>
      ) : null}
    </PopcornTapContext.Provider>
  );
}
