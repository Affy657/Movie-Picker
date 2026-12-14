import { useCallback, useLayoutEffect, useRef } from 'react';
import { haptic } from '@/shared/utils/haptics';
import { pulseElement } from '@/shared/utils/motion';

const PRESS_MEMORY_MS = 1500;
const TURNED_ON_SCALE = 1.3;
const TURNED_OFF_SCALE = 1.12;

export function useToggleFeedback<T extends HTMLElement>(active: boolean) {
  const ref = useRef<T>(null);
  const pressedAt = useRef(Number.NEGATIVE_INFINITY);

  useLayoutEffect(() => {
    const recent = Date.now() - pressedAt.current < PRESS_MEMORY_MS;
    pressedAt.current = Number.NEGATIVE_INFINITY;
    if (!recent) return;
    pulseElement(ref.current?.querySelector('svg'), active ? TURNED_ON_SCALE : TURNED_OFF_SCALE);
  }, [active]);

  const press = useCallback(() => {
    pressedAt.current = Date.now();
    haptic('tap');
  }, []);

  return { ref, press };
}
