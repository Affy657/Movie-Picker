import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { setupServer } from 'msw/node';
import { http } from 'msw';
import { apiErrorJson, apiJson } from '@/mocks/apiJson';
import { buildUserProfile } from '@/test-utils/userProfile';
import { buildPasskey } from '@/test-utils/passkey';
import LoginPage from '@/features/auth/pages/LoginPage';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { TEST_API_V1 } from '@/mocks/handlers';
import {
  PASSKEY_CREATION_OPTIONS,
  PASSKEY_REQUEST_OPTIONS,
  browserRefusal,
  fakeAssertion,
  fakeAttestation,
  installFakeWebAuthn,
  type FakeWebAuthn,
} from '@/test-utils/fakeWebAuthn';
import { passkeysHere } from '@/features/auth/passkeys/passkeysHere';
import { PASSKEY_CEREMONY_LIFETIME_MS } from '@/features/auth/passkeys/usePasskeySignIn';

function renderLogin(initialPath = '/login') {
  return render(
    <AppTestProviders>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<h1>Accueil test</h1>} />
        </Routes>
      </MemoryRouter>
    </AppTestProviders>
  );
}

describe('LoginPage with passkeys', () => {
  const server = setupServer();
  let sessionActive = false;
  let passkeyCount = 0;
  let snoozed = 0;
  let webAuthn: FakeWebAuthn;

  function useAccountHandlers() {
    server.use(
      http.get(`${TEST_API_V1}/auth/me`, () =>
        sessionActive
          ? apiJson<'UserProfileResponse'>(buildUserProfile({ passkeyCount }))
          : apiErrorJson(401, 'unauthorized')
      ),
      http.post(`${TEST_API_V1}/auth/login`, () => {
        sessionActive = true;
        return apiJson<'LoginResponse'>({
          userId: 'u1',
          displayName: 'Léa',
          twoFactorRequired: false,
        });
      }),
      http.post(`${TEST_API_V1}/auth/passkeys/sign-in/options`, () =>
        apiJson<'PasskeyOptionsResponse'>({
          options: PASSKEY_REQUEST_OPTIONS,
          token: 'sign-in-token',
        })
      ),
      http.post(`${TEST_API_V1}/auth/me/passkeys/prompt-snooze`, () => {
        snoozed++;
        return new Response(null, { status: 204 });
      }),
      http.post(`${TEST_API_V1}/auth/me/passkeys/options`, () =>
        apiJson<'PasskeyOptionsResponse'>({ options: PASSKEY_CREATION_OPTIONS, token: 'reg-token' })
      ),
      http.post(`${TEST_API_V1}/auth/me/passkeys`, () => {
        passkeyCount = 1;
        return apiJson<'PasskeyResponse'>(
          buildPasskey({ id: 'pk-new', authenticator: 'iCloudKeychain' }),
          { status: 201 }
        );
      })
    );
  }

  async function signInWithPassword() {
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/^e-mail$/i), 'lea@test.local');
    await user.type(screen.getByLabelText(/^mot de passe$/i), 'abcd1234');
    await user.click(screen.getByRole('button', { name: /^se connecter$/i }));
    return user;
  }

  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  beforeEach(() => {
    sessionActive = false;
    passkeyCount = 0;
    snoozed = 0;
    localStorage.clear();
    localStorage.setItem('moviepicker-locale', 'fr');
    webAuthn = installFakeWebAuthn();
    useAccountHandlers();
  });
  afterEach(() => {
    server.resetHandlers();
    webAuthn.restore();
  });
  afterAll(() => server.close());

  it('signs in with the passkey button and remembers the passkey on this device', async () => {
    let sent: unknown;
    server.use(
      http.post(`${TEST_API_V1}/auth/passkeys/sign-in`, async ({ request }) => {
        sent = await request.json();
        sessionActive = true;
        return apiJson<'PasskeySignInResponse'>({
          userId: 'u1',
          displayName: 'Léa',
          passkeyId: 'pk1',
        });
      })
    );
    webAuthn.get.mockResolvedValue(fakeAssertion());
    const user = userEvent.setup();
    renderLogin('/login?returnTo=%2F');

    await user.click(screen.getByRole('button', { name: 'Continuer avec une passkey' }));

    expect(await screen.findByRole('heading', { name: 'Accueil test' })).toBeInTheDocument();
    expect(sent).toMatchObject({ token: 'sign-in-token', returnTo: '/' });
    expect(passkeysHere().has('pk1')).toBe(true);
  });

  it('says nothing when the browser window is dismissed', async () => {
    webAuthn.get.mockRejectedValue(browserRefusal());
    const user = userEvent.setup();
    renderLogin();

    await user.click(screen.getByRole('button', { name: 'Continuer avec une passkey' }));

    await waitFor(() => expect(webAuthn.get).toHaveBeenCalled());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('explains that a deleted passkey belongs to no account any more', async () => {
    server.use(
      http.post(`${TEST_API_V1}/auth/passkeys/sign-in`, () => apiErrorJson(400, 'passkey_unknown'))
    );
    webAuthn.get.mockResolvedValue(fakeAssertion());
    const user = userEvent.setup();
    renderLogin();

    await user.click(screen.getByRole('button', { name: 'Continuer avec une passkey' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Cette passkey ne correspond plus à aucun compte'
    );
  });

  it('says the sign-in did not work when the server refuses the passkey', async () => {
    server.use(
      http.post(`${TEST_API_V1}/auth/passkeys/sign-in`, () => apiErrorJson(400, 'passkey_rejected'))
    );
    webAuthn.get.mockResolvedValue(fakeAssertion());
    const user = userEvent.setup();
    renderLogin();

    await user.click(screen.getByRole('button', { name: 'Continuer avec une passkey' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'La connexion par passkey n’a pas abouti.'
    );
  });

  it('lets the browser offer the passkey from the e-mail field', async () => {
    webAuthn.restore();
    webAuthn = installFakeWebAuthn({
      isConditionalMediationAvailable: () => Promise.resolve(true),
    });
    let signIns = 0;
    server.use(
      http.post(`${TEST_API_V1}/auth/passkeys/sign-in`, () => {
        signIns++;
        sessionActive = true;
        return apiJson<'PasskeySignInResponse'>({
          userId: 'u1',
          displayName: 'Léa',
          passkeyId: 'pk1',
        });
      })
    );
    webAuthn.get.mockResolvedValue(fakeAssertion());

    renderLogin('/login?returnTo=%2F');

    expect(screen.getByLabelText(/^e-mail$/i)).toHaveAttribute('autocomplete', 'username webauthn');
    expect(await screen.findByRole('heading', { name: 'Accueil test' })).toBeInTheDocument();
    expect(webAuthn.get.mock.calls.at(0)?.at(0)).toMatchObject({ mediation: 'conditional' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(webAuthn.get).toHaveBeenCalledTimes(1);
    expect(signIns).toBe(1);
  });

  it('renews the e-mail field passkey offer before the server forgets its challenge', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      webAuthn.restore();
      webAuthn = installFakeWebAuthn({
        isConditionalMediationAvailable: () => Promise.resolve(true),
      });
      let optionsServed = 0;
      server.use(
        http.post(`${TEST_API_V1}/auth/passkeys/sign-in/options`, () => {
          optionsServed++;
          return apiJson<'PasskeyOptionsResponse'>({
            options: PASSKEY_REQUEST_OPTIONS,
            token: `sign-in-token-${optionsServed}`,
          });
        })
      );
      const signals: AbortSignal[] = [];
      webAuthn.get.mockImplementation(
        ({ signal }: { signal: AbortSignal }) =>
          new Promise((_, reject) => {
            signals.push(signal);
            signal.addEventListener('abort', () => reject(browserRefusal('AbortError')));
          })
      );

      renderLogin();
      await waitFor(() => expect(webAuthn.get).toHaveBeenCalledTimes(1));

      await vi.advanceTimersByTimeAsync(PASSKEY_CEREMONY_LIFETIME_MS - 1000);

      await waitFor(() => expect(webAuthn.get).toHaveBeenCalledTimes(2));
      expect(optionsServed).toBe(2);
      expect(signals[0]?.aborted).toBe(true);
      expect(signals[1]?.aborted).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('offers a passkey after a password sign-in, and later snoozes the offer', async () => {
    renderLogin('/login?returnTo=%2F');
    const user = await signInWithPassword();

    expect(
      await screen.findByRole('heading', { name: 'Connexion plus rapide' })
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Plus tard' }));

    expect(await screen.findByRole('heading', { name: 'Accueil test' })).toBeInTheDocument();
    expect(snoozed).toBe(1);
  });

  it('creates the offered passkey, then goes on', async () => {
    webAuthn.create.mockResolvedValue(fakeAttestation());
    renderLogin('/login?returnTo=%2F');
    const user = await signInWithPassword();

    await user.click(await screen.findByRole('button', { name: 'Créer une passkey' }));

    expect(await screen.findByText('Passkey créée')).toBeInTheDocument();
    expect(passkeysHere().has('pk-new')).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Continuer' }));
    expect(await screen.findByRole('heading', { name: 'Accueil test' })).toBeInTheDocument();
  });

  it('says so when the offered passkey is already on the account', async () => {
    webAuthn.create.mockRejectedValue(browserRefusal('InvalidStateError'));
    renderLogin();
    const user = await signInWithPassword();

    await user.click(await screen.findByRole('button', { name: 'Créer une passkey' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Cette passkey est déjà enregistrée sur votre compte.'
    );
  });

  it('goes straight on when the account already has a passkey', async () => {
    passkeyCount = 1;
    renderLogin('/login?returnTo=%2F');

    await signInWithPassword();

    expect(await screen.findByRole('heading', { name: 'Accueil test' })).toBeInTheDocument();
  });
});
