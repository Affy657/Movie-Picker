import { useEffect, useSyncExternalStore } from 'react';
import { safeLocalStorageGet, safeLocalStorageSet } from '@/shared/utils/safeStorage';

const STORAGE_KEY = 'mp.recent-pages';
const OWNER_KEY = 'mp.recent-pages-owner';
const RECENT_PAGES_LIMIT = 5;
const RECENT_PAGE_KINDS = ['night', 'movie', 'show', 'list', 'group', 'profile'] as const;

export type RecentPageKind = (typeof RECENT_PAGE_KINDS)[number];

export interface RecentPage {
  to: string;
  label: string;
  kind: RecentPageKind;
  posterPath?: string | null;
}

const NO_PAGE: readonly RecentPage[] = [];
const listeners = new Set<() => void>();
let snapshot: readonly RecentPage[] | null = null;

function isRecentPage(value: unknown): value is RecentPage {
  if (typeof value !== 'object' || value === null) return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.to === 'string' &&
    typeof entry.label === 'string' &&
    (RECENT_PAGE_KINDS as readonly unknown[]).includes(entry.kind) &&
    (entry.posterPath === undefined ||
      entry.posterPath === null ||
      typeof entry.posterPath === 'string')
  );
}

function parseStored(raw: string | null): readonly RecentPage[] {
  if (!raw) return NO_PAGE;
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.every(isRecentPage) ? parsed : NO_PAGE;
  } catch {
    return NO_PAGE;
  }
}

function currentPages(): readonly RecentPage[] {
  snapshot ??= parseStored(safeLocalStorageGet(STORAGE_KEY));
  return snapshot;
}

function store(pages: readonly RecentPage[]): void {
  snapshot = pages;
  safeLocalStorageSet(STORAGE_KEY, JSON.stringify(pages));
  for (const listener of listeners) listener();
}

export function readRecentPages(): RecentPage[] {
  snapshot = null;
  return [...currentPages()];
}

export function recordRecentPage(page: RecentPage): void {
  const others = currentPages().filter((recent) => recent.to !== page.to);
  store([page, ...others].slice(0, RECENT_PAGES_LIMIT));
}

export function forgetRecentPages(): void {
  store(NO_PAGE);
}

export function keepRecentPagesOf(ownerId: string | null): void {
  const owner = safeLocalStorageGet(OWNER_KEY) || null;
  if (owner === ownerId) return;
  if (owner !== null) forgetRecentPages();
  safeLocalStorageSet(OWNER_KEY, ownerId ?? '');
}

export function isRecentPageAt(page: RecentPage, pathname: string): boolean {
  return pathname === page.to || pathname.startsWith(`${page.to}-`);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useRecentPages(): readonly RecentPage[] {
  return useSyncExternalStore(subscribe, currentPages, () => NO_PAGE);
}

export function useRecordRecentPage(page: RecentPage | null): void {
  const key = page ? JSON.stringify(page) : null;
  useEffect(() => {
    if (key) recordRecentPage(JSON.parse(key) as RecentPage);
  }, [key]);
}
