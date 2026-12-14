import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { MovieSearchItem } from '@/features/movies/api/moviesApi';

type ReturnPoint = { scrollTop: number; trigger: HTMLElement };

export function usePreviewNavigation() {
  const [preview, setPreview] = useState<MovieSearchItem | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const returnPointRef = useRef<ReturnPoint | null>(null);

  useLayoutEffect(() => {
    const scroller = bodyRef.current?.parentElement;
    if (preview) {
      if (scroller) scroller.scrollTop = 0;
      headingRef.current?.focus({ preventScroll: true });
      return;
    }
    const back = returnPointRef.current;
    if (!back) return;
    returnPointRef.current = null;
    if (scroller) scroller.scrollTop = back.scrollTop;
    if (back.trigger.isConnected) back.trigger.focus({ preventScroll: true });
  }, [preview]);

  const openPreview = useCallback((item: MovieSearchItem, trigger: HTMLElement) => {
    returnPointRef.current = {
      scrollTop: bodyRef.current?.parentElement?.scrollTop ?? 0,
      trigger,
    };
    setPreview(item);
  }, []);

  const closePreview = useCallback(() => setPreview(null), []);

  return { preview, openPreview, replacePreview: setPreview, closePreview, bodyRef, headingRef };
}
