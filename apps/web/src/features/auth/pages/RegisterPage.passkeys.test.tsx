import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { setupServer } from 'msw/node';
import { http } from 'msw';
import { apiErrorJson, apiJson } from '@/mocks/apiJson';
import { buildUserProfile } from '@/test-utils/userProfile';
import { buildPasskey } from '@/test-utils/passkey';
import RegisterPage from '@/features/auth/pages/RegisterPage';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { TEST_API_V1 } from '@/mocks/handlers';
import {
  PASSKEY_CREATION_OPTIONS,
  browserRefusal,
  fakeAttestation,
  installFakeWebAuthn,
  type FakeWebAuthn,
} from '@/test-utils/fakeWebAuthn';
import { passkeysHere } from '@/features/auth/passkeys/passkeysHere';

function renderRegister(initialPath = '/register?returnTo=%2F') {
  return render(
    <AppTestProviders>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/" element={<h1>Accueil après inscription</h1>} />
          <Route path="/bienvenue" element={<h1>Parcours d’accueil</h1>} />
        </Routes>
      </MemoryRouter>
    </AppTestProviders>
  );
}

describe('RegisterPage with a passkey', () => {
  const server = setupServer();
  let sessionActive = false;
  let optionsSent: unknown;
  let signUpSent: unknown;
  let webAuthn: FakeWebAuthn;

  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  beforeEach(() => {
    sessionActive = false;
    optionsSent = undefined;
    signUpSent = undefined;
    localStorage.clear();
    localStorage.setItem('moviepicker-locale', 'fr');
    webAuthn = installFakeWebAuthn();
    server.use(
      http.get(`${TEST_API_V1}/auth/me`, () =>
        sessionActive
          ? apiJson<'UserProfileResponse'>(
              buildUserProfile({ hasPassword: false, linkedProviders: [], passkeyCount: 1 })
            )
          : apiErrorJson(401, 'unauthorized')
      ),
      http.post(`${TEST_API_V1}/auth/passkeys/sign-up/options`, async ({ request }) => {
        optionsSent = await request.json();
        return apiJson<'PasskeyOptionsResponse'>({
          options: PASSKEY_CREATION_OPTIONS,
          token: 'sign-up-token',
        });
      }),
      http.post(`${TEST_API_V1}/auth/passkeys/sign-up`, async ({ request }) => {
        signUpSent = await request.json();
        sessionActive = true;
        return apiJson<'RegisterResponse'>({ userId: 'u1', displayName: 'Sam' }, { status: 201 });
      }),
      http.get(`${TEST_API_V1}/auth/me/passkeys`, () =>
        apiJson<'PasskeyListResponse'>({ items: [buildPasskey({ id: 'pk-first' })] })
      )
    );
  });
  afterEach(() => {
    server.resetHandlers();
    webAuthn.restore();
  });
  afterAll(() => server.close());

  async function fillWithPasskey() {
    const user = userEvent.setup();
    await user.click(
      screen.getByRole('button', { name: 'S’inscrire avec une passkey, sans mot de passe' })
    );
    await user.type(screen.getByLabelText(/^nom affiché$/i), 'Sam');
    await user.type(screen.getByLabelText(/^e-mail$/i), 'sam@test.local');
    return user;
  }

  it('creates the account with a passkey and no password', async () => {
    webAuthn.create.mockResolvedValue(fakeAttestation());
    renderRegister();

    const user = await fillWithPasskey();
    expect(screen.queryByLabelText(/^mot de passe$/i)).not.toBeInTheDocument();
    expect(screen.getByText(/votre appareil va créer une passkey/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Créer mon compte avec une passkey' }));

    expect(
      await screen.findByRole('heading', { name: 'Parcours d’accueil' })
    ).toBeInTheDocument();
    expect(optionsSent).toEqual({ email: 'sam@test.local', displayName: 'Sam' });
    expect(signUpSent).toMatchObject({ token: 'sign-up-token', returnTo: '/', locale: 'fr' });
    await waitFor(() => expect(passkeysHere().has('pk-first')).toBe(true));
  });

  it('stays quiet when the browser window is dismissed', async () => {
    webAuthn.create.mockRejectedValue(browserRefusal());
    renderRegister();

    const user = await fillWithPasskey();
    await user.click(screen.getByRole('button', { name: 'Créer mon compte avec une passkey' }));

    await waitFor(() => expect(webAuthn.create).toHaveBeenCalled());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(signUpSent).toBeUndefined();
  });

  it('says so when the browser could not make the passkey', async () => {
    webAuthn.create.mockRejectedValue(browserRefusal('SecurityError'));
    renderRegister();

    const user = await fillWithPasskey();
    await user.click(screen.getByRole('button', { name: 'Créer mon compte avec une passkey' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('La passkey n’a pas pu être créée');
  });

  it('shows the server reason when the e-mail is taken', async () => {
    server.use(
      http.post(`${TEST_API_V1}/auth/passkeys/sign-up/options`, () =>
        apiErrorJson(409, 'email_taken')
      )
    );
    renderRegister();

    const user = await fillWithPasskey();
    await user.click(screen.getByRole('button', { name: 'Créer mon compte avec une passkey' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(webAuthn.create).not.toHaveBeenCalled();
  });

  it('checks the name and e-mail before asking the browser', async () => {
    renderRegister();
    const user = userEvent.setup();

    await user.click(
      screen.getByRole('button', { name: 'S’inscrire avec une passkey, sans mot de passe' })
    );
    await user.click(screen.getByRole('button', { name: 'Créer mon compte avec une passkey' }));

    expect(await screen.findByText(/adresse e-mail valide/i)).toBeInTheDocument();
    expect(optionsSent).toBeUndefined();
  });

  it('brings the password back on request', async () => {
    renderRegister();
    const user = await fillWithPasskey();

    await user.click(screen.getByRole('button', { name: 'Utiliser un mot de passe' }));

    expect(screen.getByLabelText(/^mot de passe$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^e-mail$/i)).toHaveValue('sam@test.local');
  });

  it('offers no passkey on a browser without them', () => {
    webAuthn.restore();
    renderRegister();

    expect(screen.queryByRole('button', { name: /avec une passkey/ })).not.toBeInTheDocument();
  });
});
