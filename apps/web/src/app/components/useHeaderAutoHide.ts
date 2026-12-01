import { useEffect, useState, type RefObject } from 'react';
import { useIsMobile } from '@/shared/hooks/useIsMobile';

const HIDE_AFTER_PX = 24;
const SHOW_AFTER_PX = 16;

const NON_TYPING_INPUTS = new Set([
  'button',
  'checkbox',
  'color',
  'file',
  'image',
  'radio',
  'range',
  'reset',
  'submit',
]);

type HeaderScrollState = { hidden: boolean; lastY: number; travel: number };

type ScrollSample = { y: number; maxY: number; revealZone: number; jumpLimit: number };

function isTypingTarget(element: Element | null): boolean {
  if (!(element instanceof HTMLElement)) return false;
  if (element.isContentEditable) return true;
  if (element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement) return true;
  return element instanceof HTMLInputElement && !NON_TYPING_INPUTS.has(element.type);
}

function isInUse(header: HTMLElement, focused: Element | null): boolean {
  return header.contains(focused) || header.querySelector('[aria-expanded="true"]') !== null;
}

function nextHeaderScroll(
  state: HeaderScrollState,
  { y, maxY, revealZone, jumpLimit }: ScrollSample
): HeaderScrollState {
  if (y <= revealZone) return { hidden: false, lastY: y, travel: 0 };
  if (y > maxY) return state;
  const delta = y - state.lastY;
  if (Math.abs(delta) > jumpLimit) return { ...state, lastY: y, travel: 0 };
  const travel = delta * state.travel > 0 ? state.travel + delta : delta;
  if (travel >= HIDE_AFTER_PX) return { hidden: true, lastY: y, travel };
  if (travel <= -SHOW_AFTER_PX) return { hidden: false, lastY: y, travel };
  return { ...state, lastY: y, travel };
}

export function useHeaderAutoHide(headerRef: RefObject<HTMLElement | null>): boolean {
  const enabled = useIsMobile();
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const header = headerRef.current;
    if (!enabled || !header) return;
    let state: HeaderScrollState = { hidden: false, lastY: window.scrollY, travel: 0 };
    let frame = 0;

    const apply = (next: HeaderScrollState) => {
      state = next;
      setHidden(next.hidden);
    };

    const sample = (): HeaderScrollState => {
      const y = window.scrollY;
      const focused = document.activeElement;
      if (isInUse(header, focused)) return { hidden: false, lastY: y, travel: 0 };
      if (isTypingTarget(focused)) return { ...state, lastY: y, travel: 0 };
      return nextHeaderScroll(state, {
        y,
        maxY: document.documentElement.scrollHeight - window.innerHeight,
        revealZone: header.offsetHeight,
        jumpLimit: window.innerHeight,
      });
    };

    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        apply(sample());
      });
    };

    const onFocusIn = () => apply({ hidden: false, lastY: window.scrollY, travel: 0 });

    window.addEventListener('scroll', onScroll, { passive: true });
    header.addEventListener('focusin', onFocusIn);
    return () => {
      window.removeEventListener('scroll', onScroll);
      header.removeEventListener('focusin', onFocusIn);
      if (frame) cancelAnimationFrame(frame);
      setHidden(false);
    };
  }, [enabled, headerRef]);

  return enabled && hidden;
}
