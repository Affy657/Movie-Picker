import { safeLocalStorageGet, safeLocalStorageSet } from '@/shared/utils/safeStorage';

const HERO_HEIGHT_KEY = 'mp.home-hero-height';
const FOR_YOU_KEY = 'mp.home-for-you';

function isRememberedHeight(value: unknown): value is { width: number; height: number } {
  if (typeof value !== 'object' || value === null) return false;
  const { width, height } = value as Record<string, unknown>;
  return typeof width === 'number' && typeof height === 'number' && height > 0;
}

export function rememberedHeroHeight(width: number): number | null {
  const raw = safeLocalStorageGet(HERO_HEIGHT_KEY);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isRememberedHeight(parsed) && parsed.width === width ? parsed.height : null;
  } catch {
    return null;
  }
}

export function rememberHeroHeight(width: number, height: number): void {
  if (height <= 0) return;
  safeLocalStorageSet(HERO_HEIGHT_KEY, JSON.stringify({ width, height: Math.round(height) }));
}

export function expectsForYouRow(): boolean {
  return safeLocalStorageGet(FOR_YOU_KEY) !== 'none';
}

export function rememberForYouRow(shown: boolean): void {
  safeLocalStorageSet(FOR_YOU_KEY, shown ? 'shown' : 'none');
}
