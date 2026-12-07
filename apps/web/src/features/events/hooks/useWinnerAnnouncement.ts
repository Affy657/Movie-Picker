import { useCallback, useEffect, useRef } from 'react';
import { postEventWheelAnnounce } from '@/features/events/api/eventsApi';
import { WHEEL_SPIN_DURATION_MS } from '@/shared/utils/wheelSpin';

export function useWinnerAnnouncement(slug: string) {
  const announceRef = useRef<{ timer: number | null; sent: boolean }>({ timer: null, sent: false });

  const announceWinner = useCallback(() => {
    const pending = announceRef.current;
    if (pending.timer !== null) {
      window.clearTimeout(pending.timer);
      pending.timer = null;
    }
    if (pending.sent) return;
    pending.sent = true;
    postEventWheelAnnounce(slug).catch(() => undefined);
  }, [slug]);

  const announceAfterSpin = useCallback(() => {
    announceRef.current = { timer: null, sent: false };
    announceRef.current.timer = window.setTimeout(announceWinner, WHEEL_SPIN_DURATION_MS);
  }, [announceWinner]);

  const latestAnnounceWinnerRef = useRef(announceWinner);
  useEffect(() => {
    latestAnnounceWinnerRef.current = announceWinner;
  }, [announceWinner]);

  useEffect(
    () => () => {
      if (announceRef.current.timer !== null) latestAnnounceWinnerRef.current();
    },
    []
  );

  return { announceWinner, announceAfterSpin };
}
