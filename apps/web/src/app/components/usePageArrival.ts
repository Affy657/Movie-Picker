import { useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router';
import { arriveElement } from '@/shared/utils/motion';

export function usePageArrival<T extends HTMLElement>(otherMotionRunning: () => boolean) {
  const ref = useRef<T>(null);
  const { pathname } = useLocation();
  const navigationType = useNavigationType();
  const shownPath = useRef(pathname);

  useLayoutEffect(() => {
    if (shownPath.current === pathname) return;
    shownPath.current = pathname;
    if (navigationType !== 'PUSH' || otherMotionRunning()) return;
    arriveElement(ref.current);
  }, [pathname, navigationType, otherMotionRunning]);

  return ref;
}
