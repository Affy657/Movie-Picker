import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { haptic, hapticsEnabled, hapticsSupported, setHapticsEnabled } from './haptics';

describe('haptics', () => {
  let vibrate: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    localStorage.clear();
    vibrate = vi.fn(() => true);
    Object.defineProperty(navigator, 'vibrate', { configurable: true, writable: true, value: vibrate });
    vi.useFakeTimers();
  });

  afterEach(() => {
    delete (navigator as Partial<Navigator>).vibrate;
    vi.useRealTimers();
  });

  it('vibrates briefly for a tap', () => {
    haptic('tap');

    expect(vibrate).toHaveBeenCalledWith(10);
  });

  it('vibrates twice for a success', () => {
    haptic('success');

    expect(vibrate).toHaveBeenCalledWith([12, 60, 18]);
  });

  it('stays silent once the person turned vibrations off', () => {
    setHapticsEnabled(false);

    haptic('tap');

    expect(hapticsEnabled()).toBe(false);
    expect(vibrate).not.toHaveBeenCalled();
  });

  it('keeps vibrations on by default and after turning them back on', () => {
    expect(hapticsEnabled()).toBe(true);
    setHapticsEnabled(false);
    setHapticsEnabled(true);

    expect(hapticsEnabled()).toBe(true);
  });

  it('spaces out ticks that come too close together', () => {
    haptic('tick');
    haptic('tick');
    vi.advanceTimersByTime(40);
    haptic('tick');

    expect(vibrate).toHaveBeenCalledTimes(2);
  });

  it('does nothing where the browser cannot vibrate', () => {
    delete (navigator as Partial<Navigator>).vibrate;

    expect(hapticsSupported()).toBe(false);
    expect(() => haptic('tap')).not.toThrow();
  });
});
