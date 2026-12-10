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

export const POPCORN_WEEK_KEY = 'mp.popcorn-week';

type StoredWeek = { week: string; best: number };

function readStoredWeek(): StoredWeek | null {
  try {
    const parsed: unknown = JSON.parse(safeLocalStorageGet(POPCORN_WEEK_KEY) ?? 'null');
    if (typeof parsed !== 'object' || parsed === null) return null;
    const { week, best } = parsed as Record<string, unknown>;
    return typeof week === 'string' && typeof best === 'number' && best > 0
      ? { week, best: Math.floor(best) }
      : null;
  } catch {
    return null;
  }
}

export function readPopcornWeekBest(week: string): number {
  const stored = readStoredWeek();
  return stored?.week === week ? stored.best : 0;
}

export function recordPopcornWeekScore(week: string, score: number): boolean {
  if (score <= readPopcornWeekBest(week)) return false;
  safeLocalStorageSet(POPCORN_WEEK_KEY, JSON.stringify({ week, best: score }));
  return true;
}
