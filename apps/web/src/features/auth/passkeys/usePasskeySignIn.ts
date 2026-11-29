import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import { postPasskeySignInOptions, type PasskeyOptions } from '@/features/auth/api/passkeysApi';
import {
  PasskeyCeremonyError,
  forgetUnknownPasskey,
  getPasskey,
  passkeyAutofillAvailable,
  passkeysSupported,
} from '@/features/auth/passkeys/webauthn';
import { rememberPasskeyHere } from '@/features/auth/passkeys/passkeysHere';
import { ApiError, getErrorMessage } from '@/shared/api/apiError';
import { useTranslation } from '@/shared/i18n';

type PasskeySignInState = {
  supported: boolean;
  busy: boolean;
  error: string | null;
  signIn: () => Promise<void>;
  clearError: () => void;
};

export function usePasskeySignIn(
  returnTo: string,
  autofill: boolean,
  onSignedIn: () => void
): PasskeySignInState {
  const { t } = useTranslation();
  const { signInWithPasskey } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [autofillRound, setAutofillRound] = useState(0);
  const autofillRef = useRef<AbortController | null>(null);
  const supported = passkeysSupported();

  const complete = useCallback(
    async (options: PasskeyOptions, credential: string) => {
      try {
        const result = await signInWithPasskey(options.token, credential, returnTo);
        rememberPasskeyHere(result.passkeyId);
        onSignedIn();
      } catch (failure) {
        if (ApiError.is(failure) && failure.reason === 'passkey_unknown') {
          void forgetUnknownPasskey(options.options, credential);
          setError(t('auth.passkeys.signInUnknown'));
        } else {
          setError(t('auth.passkeys.signInFailed'));
        }
        throw failure;
      }
    },
    [onSignedIn, returnTo, signInWithPasskey, t]
  );

  const completeFromAutofill = useEffectEvent((options: PasskeyOptions, credential: string) =>
    complete(options, credential)
  );

  useEffect(() => {
    if (!autofill) return undefined;
    const controller = new AbortController();
    autofillRef.current = controller;
    let picked = false;
    const listen = async () => {
      if (!(await passkeyAutofillAvailable()) || controller.signal.aborted) return;
      const options = await postPasskeySignInOptions();
      if (controller.signal.aborted) return;
      const credential = await getPasskey(options.options, {
        conditional: true,
        signal: controller.signal,
      });
      picked = true;
      setError(null);
      setBusy(true);
      try {
        await completeFromAutofill(options, credential);
      } finally {
        setBusy(false);
      }
    };
    listen().catch(() => {
      if (picked && !controller.signal.aborted) setAutofillRound((round) => round + 1);
    });
    return () => controller.abort();
  }, [autofill, autofillRound]);

  const signIn = useCallback(async () => {
    autofillRef.current?.abort();
    setError(null);
    setBusy(true);
    let options: PasskeyOptions | null = null;
    try {
      options = await postPasskeySignInOptions();
      const credential = await getPasskey(options.options);
      await complete(options, credential);
    } catch (failure) {
      if (!options) setError(getErrorMessage(failure, t('auth.passkeys.signInFailed')));
      else if (PasskeyCeremonyError.is(failure) && failure.failure !== 'cancelled')
        setError(t('auth.passkeys.signInFailed'));
      setAutofillRound((round) => round + 1);
    } finally {
      setBusy(false);
    }
  }, [complete, t]);

  const clearError = useCallback(() => setError(null), []);

  return { supported, busy, error, signIn, clearError };
}
