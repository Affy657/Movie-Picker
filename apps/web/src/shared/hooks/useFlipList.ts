import { useLayoutEffect, useRef, type RefObject } from 'react';
import { motionAllowed, slideElementFrom } from '@/shared/utils/motion';

const MAX_SLIDING_ITEMS = 60;
const FLIP_KEY_ATTRIBUTE = 'data-flip-key';

export interface Placement {
  element: Element;
  x: number;
  y: number;
}

interface Snapshot {
  container: HTMLElement;
  order: string;
  placements: Map<string, Placement>;
}

export function measureFlipPlacements(container: HTMLElement): Map<string, Placement> {
  const origin = container.getBoundingClientRect();
  const placements = new Map<string, Placement>();
  for (const element of container.querySelectorAll(`[${FLIP_KEY_ATTRIBUTE}]`)) {
    const key = element.getAttribute(FLIP_KEY_ATTRIBUTE);
    if (!key) continue;
    const rect = element.getBoundingClientRect();
    placements.set(key, { element, x: rect.left - origin.left, y: rect.top - origin.top });
  }
  return placements;
}

export function useFlipList(
  containerRef: RefObject<HTMLElement | null>,
  order: readonly string[]
): void {
  const snapshotRef = useRef<Snapshot | null>(null);
  const orderKey = order.join('\n');

  useLayoutEffect(() => {
    const container = containerRef.current;
    const previous = snapshotRef.current;
    if (!container || order.length > MAX_SLIDING_ITEMS || !motionAllowed()) {
      snapshotRef.current = null;
      return;
    }
    const placements = measureFlipPlacements(container);
    snapshotRef.current = { container, order: orderKey, placements };
    if (previous?.container !== container || previous.order === orderKey) return;
    for (const [key, now] of placements) {
      const before = previous.placements.get(key);
      if (!before) continue;
      const dx = Math.round(before.x - now.x);
      const dy = Math.round(before.y - now.y);
      slideElementFrom(now.element, dx, dy);
    }
  });
}
