import { safeLocalStorageGet, safeLocalStorageSet } from '@/shared/utils/safeStorage';

const STORAGE_KEY = 'mp.passkeys-here';
const MAX_REMEMBERED = 20;

export function passkeysHere(): ReadonlySet<string> {
  const raw = safeLocalStorageGet(STORAGE_KEY);
  if (!raw) return new Set();
  try {
    const parsed: unknown = JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : []);
  } catch {
    return new Set();
  }
}

function save(ids: Iterable<string>): void {
  safeLocalStorageSet(STORAGE_KEY, JSON.stringify([...ids].slice(-MAX_REMEMBERED)));
}

export function rememberPasskeyHere(id: string): void {
  const ids = new Set(passkeysHere());
  ids.delete(id);
  ids.add(id);
  save(ids);
}

export function forgetPasskeyHere(id: string): void {
  const ids = new Set(passkeysHere());
  if (ids.delete(id)) save(ids);
}
