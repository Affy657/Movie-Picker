import { vi } from 'vitest';

const originalAnimate = Object.getOwnPropertyDescriptor(Element.prototype, 'animate');

export function stubElementAnimate() {
  const animate = vi.fn<Element['animate']>(
    () => ({ cancel: vi.fn(), finished: Promise.resolve() }) as unknown as Animation
  );
  Object.defineProperty(Element.prototype, 'animate', {
    configurable: true,
    writable: true,
    value: animate,
  });
  return animate;
}

export function removeElementAnimate() {
  delete (Element.prototype as Partial<Element>).animate;
}

export function restoreElementAnimate() {
  if (originalAnimate) Object.defineProperty(Element.prototype, 'animate', originalAnimate);
  else removeElementAnimate();
}

export function stubVibrate() {
  const vibrate = vi.fn<Navigator['vibrate']>(() => true);
  Object.defineProperty(navigator, 'vibrate', {
    configurable: true,
    writable: true,
    value: vibrate,
  });
  return vibrate;
}

export function removeVibrate() {
  delete (navigator as Partial<Navigator>).vibrate;
}
