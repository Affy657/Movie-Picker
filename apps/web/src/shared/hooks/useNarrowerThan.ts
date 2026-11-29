import { useLayoutEffect, useRef, useState } from 'react';

export function useNarrowerThan<T extends HTMLElement>(threshold: number) {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState<number | null>(null);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const initialWidth = element.getBoundingClientRect().width;
    if (initialWidth) setWidth(initialWidth);
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const next = entries[0]?.contentRect.width;
      if (next) setWidth(next);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return { ref, width, narrow: width !== null && width < threshold };
}
