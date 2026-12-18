import {
  safeSessionStorageGet,
  safeSessionStorageRemove,
  safeSessionStorageSet,
} from '@/shared/utils/safeStorage';

const TAB_STORAGE_KEY = 'mp.analytics-once';
const MAX_REMEMBERED_KEYS = 200;

let seenInPage = new Set<string>();

function readTabKeys(): string[] {
  const raw = safeSessionStorageGet(TAB_STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((key): key is string => typeof key === 'string')
      : [];
  } catch {
    return [];
  }
}

function writeTabKeys(keys: string[]): void {
  safeSessionStorageSet(TAB_STORAGE_KEY, JSON.stringify(keys.slice(-MAX_REMEMBERED_KEYS)));
}

export function firstTimeInTab(key: string): boolean {
  if (seenInPage.has(key)) return false;
  seenInPage.add(key);
  const tabKeys = readTabKeys();
  if (tabKeys.includes(key)) return false;
  writeTabKeys([...tabKeys, key]);
  return true;
}

export function resetOnceInTabForTests(options: { keepTabStorage?: boolean } = {}): void {
  seenInPage = new Set<string>();
  if (options.keepTabStorage) return;
  safeSessionStorageRemove(TAB_STORAGE_KEY);
}
