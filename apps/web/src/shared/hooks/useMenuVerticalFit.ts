import { useLayoutEffect, useState, type RefObject } from 'react';
import { MENU_ANCHOR_GAP_PX, MENU_VIEWPORT_MARGIN_PX } from '@/shared/components/menuGeometry';
import { motionAllowed } from '@/shared/utils/motion';

export type MenuPlacement = 'bottom' | 'top';

export type MenuPlacementPreference = 'auto' | 'top' | 'bottom';

export type MenuVerticalFit = {
  placement: MenuPlacement;
  maxHeight: number | null;
};

const FITS_BELOW: MenuVerticalFit = { placement: 'bottom', maxHeight: null };

export function fitMenuVertically(
  anchor: Pick<DOMRect, 'top' | 'bottom'>,
  panelHeight: number,
  viewportHeight: number,
  preference: MenuPlacementPreference = 'auto',
  topInset = 0
): MenuVerticalFit {
  const roomBelow = viewportHeight - anchor.bottom - MENU_ANCHOR_GAP_PX - MENU_VIEWPORT_MARGIN_PX;
  const roomAbove = anchor.top - topInset - MENU_ANCHOR_GAP_PX - MENU_VIEWPORT_MARGIN_PX;
  if (preference === 'bottom') return FITS_BELOW;
  if (preference === 'top') {
    return { placement: 'top', maxHeight: panelHeight <= roomAbove ? null : roomAbove };
  }
  if (panelHeight <= roomBelow) return FITS_BELOW;
  if (roomAbove > roomBelow) {
    return { placement: 'top', maxHeight: panelHeight <= roomAbove ? null : roomAbove };
  }
  return { placement: 'bottom', maxHeight: roomBelow };
}

function coveredByHeader(anchor: HTMLElement): number {
  if (anchor.closest('dialog, [role="dialog"], [data-app-header]')) return 0;
  const header = document.querySelector('[data-app-header]');
  return header ? Math.max(0, header.getBoundingClientRect().bottom) : 0;
}

function sameFit(a: MenuVerticalFit, b: MenuVerticalFit): boolean {
  return a.placement === b.placement && a.maxHeight === b.maxHeight;
}

export function useMenuVerticalFit(
  open: boolean,
  anchorRef: RefObject<HTMLElement | null>,
  panelRef: RefObject<HTMLElement | null>,
  preference: MenuPlacementPreference = 'auto'
): MenuVerticalFit {
  const [fit, setFit] = useState<MenuVerticalFit>(FITS_BELOW);

  useLayoutEffect(() => {
    if (!open) {
      setFit(FITS_BELOW);
      return;
    }
    const anchor = anchorRef.current;
    const panel = panelRef.current;
    if (!anchor || !panel) return;

    const compute = () => {
      const next = fitMenuVertically(
        anchor.getBoundingClientRect(),
        panel.scrollHeight,
        globalThis.innerHeight,
        preference,
        coveredByHeader(anchor)
      );
      setFit((current) => (sameFit(current, next) ? current : next));
    };

    compute();
    if (preference === 'bottom') {
      const overflow =
        anchor.getBoundingClientRect().bottom +
        MENU_ANCHOR_GAP_PX +
        panel.offsetHeight +
        MENU_VIEWPORT_MARGIN_PX -
        globalThis.innerHeight;
      if (overflow > 0) {
        globalThis.scrollBy({ top: overflow, behavior: motionAllowed() ? 'smooth' : 'auto' });
      }
    }
    globalThis.addEventListener('resize', compute);
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => compute());
    observer?.observe(panel);
    return () => {
      globalThis.removeEventListener('resize', compute);
      observer?.disconnect();
    };
  }, [open, anchorRef, panelRef, preference]);

  return fit;
}
