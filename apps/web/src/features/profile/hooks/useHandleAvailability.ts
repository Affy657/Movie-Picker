import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from '@/shared/i18n';
import { getErrorMessage } from '@/shared/api/apiError';
import { fetchHandleAvailability } from '@/features/profile/api/profileApi';

const CHECK_DELAY_MS = 400;

type Verdict =
  { handle: string; state: 'available' } | { handle: string; state: 'refused'; message: string };

export type HandleAvailability = { state: 'idle' } | { state: 'checking' } | Verdict;

export function normalizeHandle(raw: string): string {
  return raw.trim().toLowerCase();
}

export function useHandleAvailability(value: string, currentHandle: string) {
  const { t } = useTranslation();
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const wanted = normalizeHandle(value);
  const isCurrent = wanted === currentHandle;

  useEffect(() => {
    if (isCurrent) return;
    const controller = new AbortController();
    const timer = globalThis.setTimeout(() => {
      fetchHandleAvailability(wanted, controller.signal)
        .then((answer) =>
          setVerdict(
            answer.available
              ? { handle: wanted, state: 'available' }
              : { handle: wanted, state: 'refused', message: t('apiErrors.handle_taken') }
          )
        )
        .catch((err: unknown) => {
          if (controller.signal.aborted) return;
          setVerdict({
            handle: wanted,
            state: 'refused',
            message: getErrorMessage(err, t('profile.settings.fallbackError')),
          });
        });
    }, CHECK_DELAY_MS);
    return () => {
      globalThis.clearTimeout(timer);
      controller.abort();
    };
  }, [wanted, isCurrent, t]);

  let status: HandleAvailability = { state: 'idle' };
  if (!isCurrent) status = verdict?.handle === wanted ? verdict : { state: 'checking' };

  const refuse = useCallback(
    (err: unknown) =>
      setVerdict({
        handle: wanted,
        state: 'refused',
        message: getErrorMessage(err, t('profile.settings.fallbackError')),
      }),
    [wanted, t]
  );

  const reset = useCallback(() => setVerdict(null), []);

  return { wanted, isCurrent, status, refuse, reset };
}
