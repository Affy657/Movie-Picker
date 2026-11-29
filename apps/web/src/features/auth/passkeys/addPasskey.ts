import {
  postPasskeyRegistration,
  postPasskeyRegistrationOptions,
  type Passkey,
} from '@/features/auth/api/passkeysApi';
import { PasskeyCeremonyError, createPasskey } from '@/features/auth/passkeys/webauthn';
import { rememberPasskeyHere } from '@/features/auth/passkeys/passkeysHere';
import { ApiError } from '@/shared/api/apiError';
import type { TranslationKey } from '@/shared/i18n';

type Translate = (key: TranslationKey) => string;

export async function addPasskey(currentPassword?: string): Promise<Passkey> {
  const options = await postPasskeyRegistrationOptions(currentPassword);
  const credential = await createPasskey(options.options);
  const passkey = await postPasskeyRegistration(options.token, credential);
  rememberPasskeyHere(passkey.id);
  return passkey;
}

export function addPasskeyFailureMessage(error: unknown, t: Translate): string | null {
  if (PasskeyCeremonyError.is(error, 'cancelled')) return null;
  if (
    PasskeyCeremonyError.is(error, 'alreadyRegistered') ||
    (ApiError.is(error) && error.reason === 'passkey_already_registered')
  )
    return t('auth.passkeys.alreadyRegistered');
  if (ApiError.is(error) && error.reason) return error.message;
  return t('auth.passkeys.addFailed');
}
