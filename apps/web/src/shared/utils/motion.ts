const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const FLASH_FALLBACK_MS = 2000;

export const MOTION_MS = {
  press: 100,
  pop: 260,
  roll: 240,
  slide: 360,
  enter: 320,
  exit: 200,
} as const;

export const MOTION_EASE = {
  reveal: 'cubic-bezier(0.22, 1, 0.36, 1)',
  spring: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
} as const;

export function motionAllowed(): boolean {
  if (typeof window === 'undefined' || typeof Element === 'undefined') return false;
  if (typeof Element.prototype.animate !== 'function') return false;
  return !window.matchMedia?.(REDUCED_MOTION_QUERY)?.matches;
}

export function animateElement(
  element: Element | null | undefined,
  keyframes: Keyframe[],
  options: KeyframeAnimationOptions
): Animation | null {
  if (!element || !motionAllowed()) return null;
  return element.animate(keyframes, options);
}

export function pulseElement(element: Element | null | undefined, scale = 1.12): Animation | null {
  return animateElement(
    element,
    [{ transform: 'scale(1)' }, { transform: `scale(${scale})` }, { transform: 'scale(1)' }],
    { duration: MOTION_MS.pop, easing: MOTION_EASE.spring }
  );
}

export function popElementIn(element: Element | null | undefined): Animation | null {
  return animateElement(
    element,
    [
      { transform: 'scale(0.4)', opacity: 0 },
      { transform: 'none', opacity: 1 },
    ],
    { duration: MOTION_MS.pop + 40, easing: MOTION_EASE.spring }
  );
}

export function rollElementIn(
  element: Element | null | undefined,
  direction: 'up' | 'down'
): Animation | null {
  const from = direction === 'up' ? '100%' : '-100%';
  return animateElement(
    element,
    [
      { transform: `translateY(${from})`, opacity: 0 },
      { transform: 'none', opacity: 1 },
    ],
    { duration: MOTION_MS.roll, easing: MOTION_EASE.reveal }
  );
}

export function slideElementFrom(
  element: Element | null | undefined,
  dx: number,
  dy: number
): Animation | null {
  if (dx === 0 && dy === 0) return null;
  return animateElement(
    element,
    [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }],
    { duration: MOTION_MS.slide, easing: MOTION_EASE.reveal }
  );
}

export function enterElement(element: Element | null | undefined): Animation | null {
  return animateElement(
    element,
    [
      { opacity: 0, transform: 'scale(0.96)' },
      { opacity: 1, transform: 'none' },
    ],
    { duration: MOTION_MS.enter, easing: MOTION_EASE.reveal }
  );
}

export function flashElement(element: Element | null | undefined): void {
  if (!element || !motionAllowed()) return;
  element.removeAttribute('data-flash');
  if (element instanceof HTMLElement) void element.offsetWidth;
  element.setAttribute('data-flash', '');
  const clear = () => {
    globalThis.clearTimeout(timer);
    element.removeEventListener('animationend', onEnd);
    element.removeAttribute('data-flash');
  };
  const onEnd = (event: Event) => {
    if (event.target === element) clear();
  };
  const timer = globalThis.setTimeout(clear, FLASH_FALLBACK_MS);
  element.addEventListener('animationend', onEnd);
}
