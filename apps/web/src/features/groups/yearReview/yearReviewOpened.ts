import { useSyncExternalStore } from 'react';
import { safeLocalStorageGet, safeLocalStorageSet } from '@/shared/utils/safeStorage';

const STORAGE_KEY = 'mp.year-review-opened';
const listeners = new Set<() => void>();

function openedYear(): string | null {
  return safeLocalStorageGet(STORAGE_KEY);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function markYearReviewOpened(year: number): void {
  if (openedYear() === String(year)) return;
  safeLocalStorageSet(STORAGE_KEY, String(year));
  listeners.forEach((listener) => listener());
}

export function useYearReviewOpened(year: number): boolean {
  return useSyncExternalStore(subscribe, openedYear, openedYear) === String(year);
}
