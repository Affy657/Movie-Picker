import { getPasskeys, postPasskeySignUpOptions } from '@/features/auth/api/passkeysApi';
import { PasskeyCeremonyError, createPasskey } from '@/features/auth/passkeys/webauthn';
import { rememberPasskeyHere } from '@/features/auth/passkeys/passkeysHere';

type FinishSignUp = (token: string, credential: string) => Promise<void>;

async function rememberFirstPasskey() {
  const [created] = await getPasskeys().catch(() => []);
  if (created) rememberPasskeyHere(created.id);
}

export async function signUpWithNewPasskey(
  email: string,
  displayName: string,
  finish: FinishSignUp,
  failedMessage: string
): Promise<boolean> {
  const { options, token } = await postPasskeySignUpOptions(email, displayName);
  let credential: string;
  try {
    credential = await createPasskey(options);
  } catch (error) {
    if (PasskeyCeremonyError.is(error, 'cancelled')) return false;
    throw PasskeyCeremonyError.is(error) ? new Error(failedMessage) : error;
  }
  await finish(token, credential);
  await rememberFirstPasskey();
  return true;
}
