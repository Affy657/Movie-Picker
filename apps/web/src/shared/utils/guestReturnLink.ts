import {
  safeLocalStorageGet,
  safeLocalStorageRemove,
  safeLocalStorageSet,
} from '@/shared/utils/safeStorage';

export const GUEST_RETURN_PARAM = 'revenir';

const RETURN_TOKEN_KEY = 'mp.guest-return';
const GUEST_NAME_KEY = 'mp.guest-name';
const FRAGMENT_PREFIX = `#${GUEST_RETURN_PARAM}=`;

type AddressParts = Pick<Location, 'pathname' | 'search' | 'hash'>;

let capturedToken: string | null = null;

function decodedOrNull(value: string): string | null {
  try {
    return decodeURIComponent(value) || null;
  } catch {
    return null;
  }
}

export function captureGuestReturnToken(
  location: AddressParts,
  replaceUrl: (url: string) => void
): void {
  const params = new URLSearchParams(location.search);
  const inFragment = location.hash.startsWith(FRAGMENT_PREFIX);
  const inQuery = params.has(GUEST_RETURN_PARAM);
  if (!inFragment && !inQuery) return;
  const fromFragment = inFragment
    ? decodedOrNull(location.hash.slice(FRAGMENT_PREFIX.length))
    : null;
  capturedToken = fromFragment ?? (params.get(GUEST_RETURN_PARAM) || null);
  params.delete(GUEST_RETURN_PARAM);
  const search = params.toString();
  const query = search ? '?' + search : '';
  replaceUrl(`${location.pathname}${query}${inFragment ? '' : location.hash}`);
}

export function takeCapturedGuestReturnToken(): string | null {
  const token = capturedToken;
  capturedToken = null;
  return token;
}

export function guestReturnUrl(
  origin: string,
  path: string,
  token: string,
  carrier: 'fragment' | 'query' = 'fragment'
): string {
  const value = encodeURIComponent(token);
  return carrier === 'query'
    ? `${origin}${path}?${GUEST_RETURN_PARAM}=${value}`
    : `${origin}${path}#${GUEST_RETURN_PARAM}=${value}`;
}

export function rememberGuestReturnToken(token: string): void {
  safeLocalStorageSet(RETURN_TOKEN_KEY, token);
}

export function storedGuestReturnToken(): string | null {
  return safeLocalStorageGet(RETURN_TOKEN_KEY) || null;
}

export function forgetGuestReturnToken(): void {
  safeLocalStorageRemove(RETURN_TOKEN_KEY);
}

export function rememberGuestName(name: string): void {
  const trimmed = name.trim();
  if (trimmed) safeLocalStorageSet(GUEST_NAME_KEY, trimmed);
}

export function lastGuestName(): string {
  return safeLocalStorageGet(GUEST_NAME_KEY) ?? '';
}
