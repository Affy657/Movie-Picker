import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  deletePasskey,
  getPasskeys,
  patchPasskey,
  postPasskeyPromptSnooze,
  postPasskeyRegistration,
  postPasskeyRegistrationOptions,
  postPasskeySignIn,
  postPasskeySignInOptions,
  postPasskeySignUp,
  postPasskeySignUpOptions,
} from '@/features/auth/api/passkeysApi';
import { clearSessionHint, hasSessionHint } from '@/features/auth/session-hint';

const mockFetchApi = vi.fn();
vi.mock('@/shared/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/api/client')>()),
  fetchApi: (...args: unknown[]) => mockFetchApi(...args),
}));

function lastCall(): { path: string; method?: string; body?: unknown } {
  const [path, init] = mockFetchApi.mock.calls.at(-1) as [
    string,
    { method?: string; body?: string } | undefined,
  ];
  return {
    path,
    method: init?.method,
    body: init?.body ? JSON.parse(init.body) : undefined,
  };
}

describe('passkeysApi', () => {
  beforeEach(() => {
    mockFetchApi.mockReset();
    mockFetchApi.mockResolvedValue({ options: '{}', token: 'T', items: [] });
    clearSessionHint();
  });

  it('asks for sign-in options without a body', async () => {
    await postPasskeySignInOptions();

    expect(lastCall()).toEqual({ path: '/auth/passkeys/sign-in/options', method: 'POST' });
  });

  it('signs in with the passkey and keeps the new session', async () => {
    await postPasskeySignIn('T', '{"id":"c"}', '/e/soiree');

    expect(lastCall()).toEqual({
      path: '/auth/passkeys/sign-in',
      method: 'POST',
      body: { token: 'T', credential: '{"id":"c"}', returnTo: '/e/soiree' },
    });
    expect(hasSessionHint()).toBe(true);
  });

  it('starts a passwordless sign-up with the e-mail and the name', async () => {
    await postPasskeySignUpOptions('nina@example.com', 'Nina');

    expect(lastCall()).toEqual({
      path: '/auth/passkeys/sign-up/options',
      method: 'POST',
      body: { email: 'nina@example.com', displayName: 'Nina' },
    });
  });

  it('finishes the sign-up in the language of the page', async () => {
    await postPasskeySignUp('T', '{"id":"c"}');

    const call = lastCall();
    expect(call.path).toBe('/auth/passkeys/sign-up');
    expect(call.body).toMatchObject({ token: 'T', credential: '{"id":"c"}' });
    expect((call.body as { locale?: string }).locale).toMatch(/^(fr|en)$/);
    expect(hasSessionHint()).toBe(true);
  });

  it('lists the passkeys of the account', async () => {
    mockFetchApi.mockResolvedValue({ items: [{ id: 'pk1' }] });

    expect(await getPasskeys()).toEqual([{ id: 'pk1' }]);
    expect(lastCall().path).toBe('/auth/me/passkeys');
  });

  it('sends the current password only when one is given', async () => {
    await postPasskeyRegistrationOptions();
    expect(lastCall().body).toEqual({});

    await postPasskeyRegistrationOptions('abcd1234');
    expect(lastCall()).toEqual({
      path: '/auth/me/passkeys/options',
      method: 'POST',
      body: { currentPassword: 'abcd1234' },
    });
  });

  it('stores the new passkey', async () => {
    await postPasskeyRegistration('T', '{"id":"c"}');

    expect(lastCall()).toEqual({
      path: '/auth/me/passkeys',
      method: 'POST',
      body: { token: 'T', credential: '{"id":"c"}' },
    });
  });

  it('renames and deletes a passkey by its id', async () => {
    await patchPasskey('pk/1', 'Mon Mac');
    expect(lastCall()).toEqual({
      path: '/auth/me/passkeys/pk%2F1',
      method: 'PATCH',
      body: { name: 'Mon Mac' },
    });

    await deletePasskey('pk1');
    expect(lastCall()).toEqual({ path: '/auth/me/passkeys/pk1', method: 'DELETE' });
  });

  it('snoozes the prompt', async () => {
    await postPasskeyPromptSnooze();

    expect(lastCall()).toEqual({ path: '/auth/me/passkeys/prompt-snooze', method: 'POST' });
  });
});
