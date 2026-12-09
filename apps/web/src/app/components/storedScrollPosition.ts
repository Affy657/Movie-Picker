import { readHistoryEntryValue } from '@/shared/hooks/useHistoryEntryState';

export const SCROLL_POSITION_NAME = 'scrollY';

export function storedScrollY(entryKey: string): number | null {
  const value = readHistoryEntryValue(entryKey, SCROLL_POSITION_NAME);
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}
