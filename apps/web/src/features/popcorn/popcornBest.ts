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

export const POPCORN_DAY_KEY = 'mp.popcorn-day';

type StoredDay = { day: string; best: number };

function readStoredDay(): StoredDay | null {
  try {
    const parsed: unknown = JSON.parse(safeLocalStorageGet(POPCORN_DAY_KEY) ?? 'null');
    if (typeof parsed !== 'object' || parsed === null) return null;
    const { day, best } = parsed as Record<string, unknown>;
    return typeof day === 'string' && typeof best === 'number' && best > 0
      ? { day, best: Math.floor(best) }
      : null;
  } catch {
    return null;
  }
}

export function readPopcornDayBest(day: string): number {
  const stored = readStoredDay();
  return stored?.day === day ? stored.best : 0;
}

export function recordPopcornDayScore(day: string, score: number): boolean {
  if (score <= readPopcornDayBest(day)) return false;
  safeLocalStorageSet(POPCORN_DAY_KEY, JSON.stringify({ day, best: score }));
  return true;
}
