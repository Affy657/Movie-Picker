import type { Passkey } from '@/features/auth/api/passkeysApi';

export function buildPasskey(overrides: Partial<Passkey> = {}): Passkey {
  return {
    id: 'pk1',
    name: null,
    authenticator: 'unknown',
    browser: null,
    operatingSystem: null,
    createdAt: '2026-11-03T10:00:00Z',
    lastUsedAt: null,
    ...overrides,
  };
}
