import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import {
  createRapidTapCounter,
  PopcornOpenContext,
  PopcornTapContext,
  RAPID_TAP_WINDOW_MS,
  usePopcornOpen,
  usePopcornTap,
} from './PopcornTapContext';

describe('createRapidTapCounter', () => {
  it('fires on the third tap when the taps follow each other quickly', () => {
    const counter = createRapidTapCounter();
    expect(counter.tap(0)).toBe(false);
    expect(counter.tap(300)).toBe(false);
    expect(counter.tap(600)).toBe(true);
  });

  it('starts counting again after a pause between two taps', () => {
    const counter = createRapidTapCounter();
    counter.tap(0);
    counter.tap(300);
    expect(counter.tap(300 + RAPID_TAP_WINDOW_MS + 1)).toBe(false);
    expect(counter.tap(400 + RAPID_TAP_WINDOW_MS)).toBe(false);
    expect(counter.tap(500 + RAPID_TAP_WINDOW_MS)).toBe(true);
  });

  it('needs three new taps after it fired', () => {
    const counter = createRapidTapCounter();
    counter.tap(0);
    counter.tap(100);
    counter.tap(200);
    expect(counter.tap(300)).toBe(false);
    expect(counter.tap(400)).toBe(false);
    expect(counter.tap(500)).toBe(true);
  });
});

describe('usePopcornTap', () => {
  it('does nothing outside of a provider', () => {
    const { result } = renderHook(() => usePopcornTap());
    expect(result.current()).toBe(false);
  });

  it('hands out the tap handler of the provider', () => {
    const handler = () => true;
    const { result } = renderHook(() => usePopcornTap(), {
      wrapper: ({ children }) => (
        <PopcornTapContext.Provider value={handler}>{children}</PopcornTapContext.Provider>
      ),
    });
    expect(result.current).toBe(handler);
  });
});

describe('usePopcornOpen', () => {
  it('does nothing outside of a provider', () => {
    const { result } = renderHook(() => usePopcornOpen());
    expect(() => result.current()).not.toThrow();
  });

  it('hands out the open handler of the provider', () => {
    const handler = () => undefined;
    const { result } = renderHook(() => usePopcornOpen(), {
      wrapper: ({ children }) => (
        <PopcornOpenContext.Provider value={handler}>{children}</PopcornOpenContext.Provider>
      ),
    });
    expect(result.current).toBe(handler);
  });
});
