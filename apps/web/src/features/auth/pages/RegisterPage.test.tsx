import { describe, it, expect, beforeAll, afterEach, afterAll, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { setupServer } from 'msw/node';
import { http } from 'msw';
import { apiErrorJson, apiJson } from '@/mocks/apiJson';
import { buildUserProfile } from '@/test-utils/userProfile';
import RegisterPage from '@/features/auth/pages/RegisterPage';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { authMeGuestHandler, TEST_API_V1 } from '@/mocks/handlers';
import { setSessionHint } from '@/features/auth/session-hint';

function renderRegister(initialPath = '/register') {
  return render(
    <AppTestProviders>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/" element={<h1>Accueil après inscription</h1>} />
          <Route path="/bienvenue" element={<h1>Parcours d’accueil</h1>} />
          <Route path="/e/:slug" element={<h1>Soirée invitée</h1>} />
        </Routes>
      </MemoryRouter>
    </AppTestProviders>
  );
}

describe('RegisterPage (MSW)', () => {
  const server = setupServer();
  let sessionActive = false;

  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  beforeEach(() => {
    sessionActive = false;
    localStorage.setItem('moviepicker-locale', 'fr');
  });
  afterEach(() => {
    server.resetHandlers();
    sessionActive = false;
  });
  afterAll(() => server.close());

  it('takes a new account to the onboarding', async () => {
    const user = userEvent.setup();
    server.use(
      http.get(`${TEST_API_V1}/auth/me`, () =>
        sessionActive
          ? apiJson<'UserProfileResponse'>(
              buildUserProfile({
                userId: 'u-reg',
                displayName: 'Sam',
                emailMasked: 's***@test.local',
                uiTheme: 'system',
                accentColor: 'default',
              })
            )
          : apiErrorJson(401, 'unauthorized')
      ),
      http.post(`${TEST_API_V1}/auth/register`, async () => {
        sessionActive = true;
        return apiJson<'RegisterResponse'>({ userId: 'u1', displayName: 'Alice' }, { status: 201 });
      })
    );

    renderRegister('/register?returnTo=%2F');

    await user.type(screen.getByLabelText(/^e-mail$/i), 'sam@test.local');
    await user.type(screen.getByLabelText(/^mot de passe$/i), 'abcd1234');
    await user.click(screen.getByRole('button', { name: /créer mon compte/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Parcours d’accueil' })).toBeInTheDocument();
    });
  });

  it('tells the server where the new account was heading', async () => {
    const user = userEvent.setup();
    let body: unknown;
    server.use(
      http.get(`${TEST_API_V1}/auth/me`, () =>
        sessionActive
          ? apiJson<'UserProfileResponse'>(
              buildUserProfile({
                userId: 'u-reg',
                displayName: 'Sam',
                emailMasked: 's***@test.local',
              })
            )
          : apiErrorJson(401, 'unauthorized')
      ),
      http.post(`${TEST_API_V1}/auth/register`, async ({ request }) => {
        body = await request.json();
        sessionActive = true;
        return apiJson<'RegisterResponse'>({ userId: 'u1', displayName: 'Alice' }, { status: 201 });
      })
    );

    renderRegister('/register?returnTo=%2Fe%2Fsoiree');

    await user.type(screen.getByLabelText(/^e-mail$/i), 'sam@test.local');
    await user.type(screen.getByLabelText(/^mot de passe$/i), 'abcd1234');
    await user.click(screen.getByRole('button', { name: /créer mon compte/i }));

    await waitFor(() =>
      expect(body).toEqual({
        email: 'sam@test.local',
        password: 'abcd1234',
        displayName: 'Sam',
        returnTo: '/e/soiree',
        locale: 'fr',
      })
    );
    expect(await screen.findByRole('heading', { name: 'Parcours d’accueil' })).toBeInTheDocument();
  });

  it('keeps the first name of the guest place it takes over, and says the night follows', async () => {
    const user = userEvent.setup();
    let body: { displayName?: string } = {};
    setSessionHint();
    server.use(
      http.get(`${TEST_API_V1}/auth/me`, () =>
        apiJson<'UserProfileResponse'>(
          buildUserProfile({ userId: 'g1', displayName: 'Hugo', isGuest: true })
        )
      ),
      http.post(`${TEST_API_V1}/auth/register`, async ({ request }) => {
        body = (await request.json()) as { displayName?: string };
        return apiJson<'RegisterResponse'>({ userId: 'g1', displayName: 'Hugo' }, { status: 201 });
      })
    );

    renderRegister('/register?returnTo=%2Fe%2Fsoiree');

    expect(
      await screen.findByText('Votre soirée, vos votes et vos notes passent dans le compte.')
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^e-mail$/i), 'sam@test.local');
    await user.type(screen.getByLabelText(/^mot de passe$/i), 'abcd1234');
    await user.click(screen.getByRole('button', { name: /créer mon compte/i }));

    await waitFor(() => expect(body.displayName).toBe('Hugo'));
  });

  it('describes the page for link previews', () => {
    renderRegister();
    expect(document.head.querySelector('meta[name="description"]')).toHaveAttribute(
      'content',
      'Créez votre compte Movie Picker, gratuit, pour organiser vos soirées ciné\u00a0: chacun propose, tout le monde vote, la roue tranche.'
    );
  });

  it('leads back to the movie night the visitor came from', () => {
    renderRegister('/register?returnTo=%2Fe%2Fsoiree-horreur');

    expect(screen.getByRole('link', { name: /retour à la soirée/i })).toHaveAttribute(
      'href',
      '/e/soiree-horreur'
    );
  });

  it('offers Google and GitHub below the form', async () => {
    server.use(
      http.get(`${TEST_API_V1}/auth/oauth/providers`, () =>
        apiJson<'OAuthProvidersResponse'>({ providers: ['google', 'github'] })
      )
    );
    renderRegister();

    const google = await screen.findByRole('link', { name: /continuer avec google/i });
    const submit = screen.getByRole('button', { name: /créer mon compte/i });
    expect(submit.compareDocumentPosition(google) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('checks the fields with the messages of the app, not the browser bubbles', async () => {
    const user = userEvent.setup();
    renderRegister();

    const form = screen.getByRole('button', { name: /créer mon compte/i }).closest('form')!;
    expect(form).toHaveAttribute('novalidate');
    await user.type(screen.getByLabelText(/^e-mail$/i), 'sam');
    await user.click(screen.getByRole('button', { name: /créer mon compte/i }));

    expect(await screen.findByText(/saisissez une adresse e-mail valide/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^e-mail$/i)).toHaveAttribute('aria-invalid', 'true');
  });

  it('asks only for an e-mail and a password, with no text around them', () => {
    renderRegister();

    expect(screen.queryByLabelText(/nom affiché/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/retrouver vos soirées/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/8 caractères minimum/i)).not.toBeInTheDocument();
  });

  it('says the profile is public by default and links the privacy policy', () => {
    renderRegister();

    expect(screen.getByText(/public par défaut/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /politique de confidentialité/i })).toHaveAttribute(
      'href',
      '/politique-de-confidentialite'
    );
  });

  it('lets the visitor see the password he types', () => {
    renderRegister();

    expect(screen.getByRole('button', { name: 'Afficher le mot de passe' })).toBeInTheDocument();
  });

  it('n’appelle pas l’API si le mot de passe ne contient pas de chiffre', async () => {
    const user = userEvent.setup();
    let registerPosts = 0;
    server.use(
      authMeGuestHandler,
      http.post(`${TEST_API_V1}/auth/register`, async () => {
        registerPosts += 1;
        return apiJson<'RegisterResponse'>({ userId: 'u1', displayName: 'Alice' }, { status: 201 });
      })
    );

    renderRegister('/register?returnTo=%2F');

    await user.type(screen.getByLabelText(/^e-mail$/i), 'sam@test.local');
    await user.type(screen.getByLabelText(/^mot de passe$/i), 'abcdefgh');
    await user.click(screen.getByRole('button', { name: /créer mon compte/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });
    expect(registerPosts).toBe(0);
  });
});
