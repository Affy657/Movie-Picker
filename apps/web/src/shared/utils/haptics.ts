import { safeLocalStorageGet, safeLocalStorageSet } from './safeStorage';

const STORAGE_KEY = 'mp.haptics';
const TICK_SPACING_MS = 35;

const PATTERNS = {
  tap: 10,
  select: 8,
  tick: 4,
  success: [12, 60, 18],
  warning: [30, 50, 30],
} as const satisfies Record<string, number | readonly number[]>;

export type HapticKind = keyof typeof PATTERNS;

let lastTickAt = Number.NEGATIVE_INFINITY;

export function hapticsSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

export function hapticsEnabled(): boolean {
  return safeLocalStorageGet(STORAGE_KEY) !== 'off';
}

export function setHapticsEnabled(enabled: boolean): void {
  safeLocalStorageSet(STORAGE_KEY, enabled ? 'on' : 'off');
}

export function haptic(kind: HapticKind): void {
  if (!hapticsSupported() || !hapticsEnabled()) return;
  if (kind === 'tick') {
    const now = Date.now();
    if (now - lastTickAt < TICK_SPACING_MS) return;
    lastTickAt = now;
  }
  const pattern = PATTERNS[kind];
  try {
    navigator.vibrate(typeof pattern === 'number' ? pattern : [...pattern]);
  } catch {
    return;
  }
}
