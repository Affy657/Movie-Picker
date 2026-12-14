import { useCallback, useLayoutEffect, useRef, type RefObject } from 'react';
import { measureFlipPlacements, type Placement } from '@/shared/hooks/useFlipList';
import { MOTION_EASE, MOTION_MS, animateElement, slideElementFrom } from '@/shared/utils/motion';

const GIVE_UP_MS = 5000;

interface PendingRemoval {
  key: string;
  placements: Map<string, Placement>;
  exit: Animation;
  giveUp: ReturnType<typeof setTimeout>;
}

export function useRemovalSlide(
  containerRef: RefObject<HTMLElement | null>,
  keys: readonly string[],
  failed: boolean
): (key: string, remove: () => void) => void {
  const pendingRef = useRef<PendingRemoval | null>(null);
  useLayoutEffect(() => {
    const pending = pendingRef.current;
    if (!pending || !failed) return;
    pendingRef.current = null;
    globalThis.clearTimeout(pending.giveUp);
    pending.exit.cancel();
  }, [failed]);

  useLayoutEffect(() => {
    const pending = pendingRef.current;
    const container = containerRef.current;
    if (!pending || !container || keys.includes(pending.key)) return;
    pendingRef.current = null;
    globalThis.clearTimeout(pending.giveUp);
    for (const [key, now] of measureFlipPlacements(container)) {
      const before = pending.placements.get(key);
      if (!before) continue;
      slideElementFrom(now.element, Math.round(before.x - now.x), Math.round(before.y - now.y));
    }
  }, [containerRef, keys]);

  useLayoutEffect(
    () => () => {
      if (pendingRef.current) globalThis.clearTimeout(pendingRef.current.giveUp);
    },
    []
  );

  return useCallback(
    (key: string, remove: () => void) => {
      const container = containerRef.current;
      const placements = container ? measureFlipPlacements(container) : null;
      const leaving = placements?.get(key)?.element;
      const exit = animateElement(
        leaving,
        [
          { opacity: 1, transform: 'none' },
          { opacity: 0, transform: 'scale(0.92)' },
        ],
        { duration: MOTION_MS.exit, easing: MOTION_EASE.reveal, fill: 'forwards' }
      );
      if (placements && exit) {
        if (pendingRef.current) globalThis.clearTimeout(pendingRef.current.giveUp);
        placements.delete(key);
        const giveUp = globalThis.setTimeout(() => {
          exit.cancel();
          if (pendingRef.current?.key === key) pendingRef.current = null;
        }, GIVE_UP_MS);
        pendingRef.current = { key, placements, exit, giveUp };
      }
      remove();
    },
    [containerRef]
  );
}
