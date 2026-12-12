import { safeLocalStorageGet, safeLocalStorageSet } from '@/shared/utils/safeStorage';

export const POPCORN_BEST_KEY = 'mp.popcorn-best';

export function readPopcornBest(): number {
  const stored = Number(safeLocalStorageGet(POPCORN_BEST_KEY));
  return Number.isFinite(stored) && stored > 0 ? Math.floor(stored) : 0;
}

export function recordPopcornScore(score: number): boolean {
  if (score <= readPopcornBest()) return false;
  safeLocalStorageSet(POPCORN_BEST_KEY, String(score));
  return true;
}
