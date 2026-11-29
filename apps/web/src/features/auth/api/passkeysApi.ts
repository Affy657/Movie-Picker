import { fetchApi } from '@/shared/api/client';
import type { ApiSchemas } from '@/shared/api/contract';
import type { ApiRequestPath } from '@/shared/api/apiRoutes';
import { preferredLocale } from '@/shared/i18n';
import { setSessionHint } from '@/features/auth/session-hint';
import { boundedReturnTo } from '@/features/auth/api/authApi';

export type PasskeyOptions = ApiSchemas['PasskeyOptionsResponse'];
export type Passkey = ApiSchemas['PasskeyResponse'];
export type PasskeyAuthenticator = ApiSchemas['PasskeyAuthenticator'];
export type PasskeySignIn = ApiSchemas['PasskeySignInResponse'];

function postJson<T>(path: ApiRequestPath, body?: unknown): Promise<T> {
  return fetchApi<T>(path, {
    method: 'POST',
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

export function postPasskeySignInOptions(): Promise<PasskeyOptions> {
  return postJson<PasskeyOptions>('/auth/passkeys/sign-in/options');
}

export async function postPasskeySignIn(
  token: string,
  credential: string,
  returnTo?: string
): Promise<PasskeySignIn> {
  const result = await postJson<PasskeySignIn>('/auth/passkeys/sign-in', {
    token,
    credential,
    returnTo: boundedReturnTo(returnTo),
  });
  setSessionHint();
  return result;
}

export function postPasskeySignUpOptions(
  email: string,
  displayName: string
): Promise<PasskeyOptions> {
  return postJson<PasskeyOptions>('/auth/passkeys/sign-up/options', { email, displayName });
}

export async function postPasskeySignUp(
  token: string,
  credential: string,
  returnTo?: string
): Promise<void> {
  await postJson('/auth/passkeys/sign-up', {
    token,
    credential,
    returnTo: boundedReturnTo(returnTo),
    locale: preferredLocale(),
  });
  setSessionHint();
}

export async function getPasskeys(): Promise<Passkey[]> {
  const result = await fetchApi<ApiSchemas['PasskeyListResponse']>('/auth/me/passkeys');
  return result.items;
}

export function postPasskeyRegistrationOptions(currentPassword?: string): Promise<PasskeyOptions> {
  return postJson<PasskeyOptions>(
    '/auth/me/passkeys/options',
    currentPassword ? { currentPassword } : {}
  );
}

export function postPasskeyRegistration(token: string, credential: string): Promise<Passkey> {
  return postJson<Passkey>('/auth/me/passkeys', { token, credential });
}

export function patchPasskey(id: string, name: string): Promise<Passkey> {
  return fetchApi<Passkey>(`/auth/me/passkeys/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ name }),
  });
}

export async function deletePasskey(id: string): Promise<void> {
  await fetchApi(`/auth/me/passkeys/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function postPasskeyPromptSnooze(): Promise<void> {
  await postJson('/auth/me/passkeys/prompt-snooze');
}
