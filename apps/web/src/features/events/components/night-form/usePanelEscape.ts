import { useEffect, useRef, type RefObject } from 'react';

export function usePanelEscape(
  panelRef: RefObject<HTMLElement | null>,
  open: boolean,
  onEscape: (panel: HTMLElement) => boolean
) {
  const onEscapeRef = useRef(onEscape);
  useEffect(() => {
    onEscapeRef.current = onEscape;
  }, [onEscape]);

  useEffect(() => {
    const panel = panelRef.current;
    if (!open || !panel) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (!onEscapeRef.current(panel)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    panel.addEventListener('keydown', handleKeyDown);
    return () => panel.removeEventListener('keydown', handleKeyDown);
  }, [panelRef, open]);
}
