import { useCallback, useEffect, useRef, type MouseEvent, type PointerEvent } from 'react';

const LONG_PRESS_MS = 500;

export function useLongPress(onLongPress: () => void, delayMs = LONG_PRESS_MS) {
  const timer = useRef<number | undefined>(undefined);
  const fired = useRef(false);

  const cancel = useCallback(() => {
    if (timer.current === undefined) return;
    clearTimeout(timer.current);
    timer.current = undefined;
  }, []);

  useEffect(() => cancel, [cancel]);

  const onPointerDown = useCallback(
    (event: PointerEvent) => {
      if (event.pointerType === 'mouse') return;
      fired.current = false;
      cancel();
      timer.current = globalThis.setTimeout(() => {
        timer.current = undefined;
        fired.current = true;
        onLongPress();
      }, delayMs);
    },
    [cancel, delayMs, onLongPress]
  );

  const onContextMenu = useCallback((event: MouseEvent) => {
    if (fired.current || timer.current !== undefined) event.preventDefault();
  }, []);

  const onClickCapture = useCallback((event: MouseEvent) => {
    if (!fired.current) return;
    fired.current = false;
    event.preventDefault();
    event.stopPropagation();
  }, []);

  return {
    onPointerDown,
    onPointerUp: cancel,
    onPointerLeave: cancel,
    onPointerCancel: cancel,
    onContextMenu,
    onClickCapture,
  };
}
