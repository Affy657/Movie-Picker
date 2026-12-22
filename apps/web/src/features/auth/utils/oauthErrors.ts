import type { TranslationKey } from '@/shared/i18n';

const OAUTH_ERROR_KEYS: Record<string, TranslationKey> = {
  provider_disabled: 'auth.oauth.errors.providerDisabled',
  external_auth_failed: 'auth.oauth.errors.externalAuthFailed',
  provider_error: 'auth.oauth.errors.providerError',
  email_not_verified: 'auth.oauth.errors.emailNotVerified',
  account_exists: 'auth.oauth.errors.accountExists',
  identity_taken: 'auth.oauth.errors.identityTaken',
  identity_unlinked: 'auth.oauth.errors.identityUnlinked',
  provider_already_linked: 'auth.oauth.errors.providerAlreadyLinked',
  reauthentication_required: 'auth.oauth.errors.reauthenticationRequired',
  account_suspended: 'auth.oauth.errors.accountSuspended',
};

export function resolveOAuthErrorKey(code: string | null): TranslationKey | null {
  if (!code) return null;
  const known = Object.hasOwn(OAUTH_ERROR_KEYS, code) ? OAUTH_ERROR_KEYS[code] : undefined;
  return known ?? 'auth.oauth.errors.generic';
}
