import { useEffect, useRef, useState } from 'react';
import { FOCUSABLE_SELECTOR } from '@/shared/hooks/useMenuFocus';

export function useExpandableList<T extends HTMLElement>() {
  const listRef = useRef<T>(null);
  const firstRevealed = useRef<number | null>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const index = firstRevealed.current;
    firstRevealed.current = null;
    if (!expanded || index === null) return;
    const item = listRef.current?.children.item(index);
    if (!(item instanceof HTMLElement)) return;
    const target = item.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
    if (target) {
      target.focus();
      return;
    }
    item.tabIndex = -1;
    item.focus();
  }, [expanded]);

  const expand = (firstRevealedIndex: number) => {
    firstRevealed.current = firstRevealedIndex;
    setExpanded(true);
  };

  return { listRef, expanded, expand };
}
