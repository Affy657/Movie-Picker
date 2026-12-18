import { createContext, useContext } from 'react';

export const RAPID_TAP_WINDOW_MS = 900;
export const RAPID_TAPS_NEEDED = 3;

export function createRapidTapCounter() {
  let count = 0;
  let lastTap = Number.NEGATIVE_INFINITY;
  return {
    tap(now: number): boolean {
      count = now - lastTap <= RAPID_TAP_WINDOW_MS ? count + 1 : 1;
      lastTap = now;
      if (count < RAPID_TAPS_NEEDED) return false;
      count = 0;
      return true;
    },
  };
}

export const PopcornTapContext = createContext<() => boolean>(() => false);

export function usePopcornTap(): () => boolean {
  return useContext(PopcornTapContext);
}

export const PopcornOpenContext = createContext<() => void>(() => undefined);

export function usePopcornOpen(): () => void {
  return useContext(PopcornOpenContext);
}
