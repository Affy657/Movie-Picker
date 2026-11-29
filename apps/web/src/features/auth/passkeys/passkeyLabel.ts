import type { Passkey } from '@/features/auth/api/passkeysApi';
import type { LocaleCode } from '@/shared/i18n/locales';
import type { TranslationKey } from '@/shared/i18n';
import { formatRelativeTime } from '@/shared/utils/formatRelativeTime';
import { formatSignInDate } from '@/features/auth/utils/sessionDevice';

type Translate = (key: TranslationKey, params?: Record<string, string>) => string;

export function passkeyLabel(passkey: Passkey, t: Translate): string {
  if (passkey.name) return passkey.name;
  if (passkey.authenticator !== 'unknown')
    return t(`auth.passkeys.authenticators.${passkey.authenticator}`);
  const { browser, operatingSystem } = passkey;
  if (browser && operatingSystem)
    return t('auth.passkeys.deviceName', { browser, os: operatingSystem });
  if (browser) return t('auth.passkeys.browserName', { browser });
  return t('auth.passkeys.plainName');
}

export function passkeyActivityLabel(passkey: Passkey, locale: LocaleCode, t: Translate): string {
  const date = formatSignInDate(passkey.createdAt, locale);
  if (!passkey.lastUsedAt) return t('auth.passkeys.addedOnNeverUsed', { date });
  return t('auth.passkeys.addedOnUsed', {
    date,
    when: formatRelativeTime(passkey.lastUsedAt, locale),
  });
}
