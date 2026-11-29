import { describe, it, expect, beforeAll, afterEach, afterAll, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { apiErrorJson, apiJson } from '@/mocks/apiJson';
import { buildUserProfile } from '@/test-utils/userProfile';
import type { QueryClient } from '@tanstack/react-query';
import AccountPage from '@/app/pages/account/AccountPage';
import { AppTestProviders, createTestQueryClient } from '@/test-utils/queryWrapper';
import { TEST_API_V1, activeSessionsHandler, passkeysHandler } from '@/mocks/handlers';
import { queryKeys } from '@/shared/hooks/queryKeys';
import { getStoredParticipant, setStoredParticipant } from '@/shared/utils/eventIdentityStorage';

const ME_NO_PASSWORD = buildUserProfile({
  userId: 'u-oauth-acc',
  displayName: 'OAuth User',
  emailMasked: 'o***@test.local',
  uiTheme: 'light',
  accentColor: 'default',
  handle: 'oauthuser',
  bio: null,
  isProfilePublic: true,
  avatarId: 'alpha',
  hasPassword: false,
  linkedProviders: ['google'],
});

function renderAccount(initialPath = '/settings', client?: QueryClient) {
  return render(
    <AppTestProviders client={client}>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route path="/settings/*" element={<AccountPage />} />
          <Route path="/" element={<div data-testid="home-marker" />} />
        </Routes>
      </MemoryRouter>
    </AppTestProviders>
  );
}

describe('AccountPage — connexions et compte sans mot de passe (MSW)', () => {
  const server = setupServer(activeSessionsHandler(), passkeysHandler());

  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  beforeEach(() => {
    localStorage.setItem('moviepicker-locale', 'fr');
    localStorage.setItem('moviepicker-ui-preference', 'light');
    localStorage.setItem('mp.session-hint', '1');
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:mock');
    globalThis.URL.revokeObjectURL = vi.fn();
    server.use(
      http.get(`${TEST_API_V1}/auth/me`, () => apiJson<'UserProfileResponse'>(ME_NO_PASSWORD)),
      http.get(`${TEST_API_V1}/auth/oauth/providers`, () =>
        apiJson<'OAuthProvidersResponse'>({ providers: ['google', 'github'] })
      )
    );
  });
  afterEach(() => {
    server.resetHandlers();
    localStorage.clear();
    sessionStorage.clear();
  });
  afterAll(() => server.close());

  it('shows Google as linked, the only sign-in method, and offers to link GitHub', async () => {
    renderAccount('/settings/integrations');

    expect(await screen.findByText('Google')).toBeInTheDocument();
    expect(
      screen.getByText(
        'C’est votre seule méthode de connexion. Définissez un mot de passe avant de pouvoir la délier.'
      )
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Délier' })).toBeDisabled();
    const linkGithub = await screen.findByRole('link', { name: /lier github/i });
    expect(linkGithub).toHaveAttribute('href', expect.stringContaining('/auth/oauth/github/start'));
  });

  it('names the provider it just linked', async () => {
    renderAccount('/settings/integrations?oauthLinked=github');

    await screen.findByText('Google');
    expect(screen.getByRole('status')).toHaveTextContent('GitHub');
  });

  it.each(['constructor', '__proto__'])(
    'shows %s from the URL as plain text, never as a property of an object',
    async (oauthLinked) => {
      renderAccount(`/settings/integrations?oauthLinked=${oauthLinked}`);

      await screen.findByText('Google');
      const banner = screen.getByRole('status');
      expect(banner).toHaveTextContent(oauthLinked);
      expect(banner).not.toHaveTextContent('[object Object]');
      expect(banner).not.toHaveTextContent('native code');
    }
  );

  it('unlinks a provider after confirmation, when it is not the last one', async () => {
    const user = userEvent.setup();
    let unlinkCalled = false;
    server.use(
      http.get(`${TEST_API_V1}/auth/me`, () =>
        apiJson<'UserProfileResponse'>({ ...ME_NO_PASSWORD, linkedProviders: ['google', 'github'] })
      ),
      http.delete(`${TEST_API_V1}/auth/me/identities/google`, () => {
        unlinkCalled = true;
        return new HttpResponse(null, { status: 204 });
      })
    );

    renderAccount('/settings/integrations');

    await screen.findByText('Google');
    const unlinkButtons = await screen.findAllByRole('button', { name: 'Délier' });
    await user.click(unlinkButtons[0]!);
    await user.click(screen.getByRole('button', { name: 'Confirmer' }));

    await waitFor(() => expect(unlinkCalled).toBe(true));
    await waitFor(() =>
      expect(screen.getByRole('link', { name: /lier google/i })).toBeInTheDocument()
    );
  });

  it('asks for a new sign-in and keeps the provider when the session is too old to unlink', async () => {
    const user = userEvent.setup();
    server.use(
      http.get(`${TEST_API_V1}/auth/me`, () =>
        apiJson<'UserProfileResponse'>({ ...ME_NO_PASSWORD, linkedProviders: ['google', 'github'] })
      ),
      http.delete(`${TEST_API_V1}/auth/me/identities/google`, () =>
        apiErrorJson(403, 'reauthentication_required')
      )
    );

    renderAccount('/settings/integrations');

    await screen.findByText('Google');
    const unlinkButtons = await screen.findAllByRole('button', { name: 'Délier' });
    await user.click(unlinkButtons[0]!);
    await user.click(screen.getByRole('button', { name: 'Confirmer' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Par sécurité, déconnectez-vous puis reconnectez-vous avant de réessayer.'
    );
    expect(screen.queryByRole('link', { name: /lier google/i })).not.toBeInTheDocument();
  });

  it('offers to set a password when the account has none', async () => {
    const user = userEvent.setup();
    let sentCurrentPassword: string | undefined;
    server.use(
      http.patch(`${TEST_API_V1}/auth/me/password`, async ({ request }) => {
        const body = (await request.json()) as { currentPassword?: string; newPassword?: string };
        sentCurrentPassword = body.currentPassword;
        return new HttpResponse(null, { status: 204 });
      })
    );

    renderAccount('/settings/securite');

    await user.click(await screen.findByRole('button', { name: 'Définir' }));
    expect(screen.queryByLabelText('Mot de passe actuel')).not.toBeInTheDocument();

    await user.type(screen.getByLabelText('Nouveau mot de passe'), 'nouveau1234');
    await user.type(screen.getByLabelText('Confirmer le nouveau mot de passe'), 'nouveau1234');
    await user.click(screen.getByRole('button', { name: 'Définir le mot de passe' }));

    await waitFor(() => expect(sentCurrentPassword ?? '').toBe(''));
  });

  it('shows the success message then redirects only after the delay', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    server.use(
      http.patch(`${TEST_API_V1}/auth/me/password`, () => new HttpResponse(null, { status: 204 }))
    );

    render(
      <AppTestProviders>
        <MemoryRouter initialEntries={['/settings/securite']}>
          <Routes>
            <Route path="/settings/*" element={<AccountPage />} />
            <Route path="/login" element={<div data-testid="login-marker" />} />
          </Routes>
        </MemoryRouter>
      </AppTestProviders>
    );

    await user.click(await screen.findByRole('button', { name: 'Définir' }));
    await user.type(screen.getByLabelText('Nouveau mot de passe'), 'nouveau1234');
    await user.type(screen.getByLabelText('Confirmer le nouveau mot de passe'), 'nouveau1234');
    await user.click(screen.getByRole('button', { name: 'Définir le mot de passe' }));

    expect(await screen.findByText(/mot de passe défini/i)).toBeInTheDocument();
    expect(screen.queryByTestId('login-marker')).not.toBeInTheDocument();

    await vi.advanceTimersByTimeAsync(4000);

    expect(await screen.findByTestId('login-marker')).toBeInTheDocument();
    vi.useRealTimers();
  });

  it('forgets what this tab cached for the account once the password change signs it out', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    server.use(
      http.patch(`${TEST_API_V1}/auth/me/password`, () => new HttpResponse(null, { status: 204 }))
    );
    const client = createTestQueryClient();
    client.setQueryData(queryKeys.watchlist.list, [{ tmdbId: 603 }]);
    setStoredParticipant('soiree-oauth', 'p1', 'OAuth User');

    render(
      <AppTestProviders client={client}>
        <MemoryRouter initialEntries={['/settings/securite']}>
          <Routes>
            <Route path="/settings/*" element={<AccountPage />} />
            <Route path="/login" element={<div data-testid="login-marker" />} />
          </Routes>
        </MemoryRouter>
      </AppTestProviders>
    );

    await user.click(await screen.findByRole('button', { name: 'Définir' }));
    await user.type(screen.getByLabelText('Nouveau mot de passe'), 'nouveau1234');
    await user.type(screen.getByLabelText('Confirmer le nouveau mot de passe'), 'nouveau1234');
    await user.click(screen.getByRole('button', { name: 'Définir le mot de passe' }));
    expect(await screen.findByText(/mot de passe défini/i)).toBeInTheDocument();

    await vi.advanceTimersByTimeAsync(4000);

    expect(await screen.findByTestId('login-marker')).toBeInTheDocument();
    await waitFor(() => expect(client.getQueryData(queryKeys.watchlist.list)).toBeUndefined());
    expect(getStoredParticipant('soiree-oauth')).toBeNull();
    vi.useRealTimers();
  });

  it('still signs this tab out when the user leaves the page before the redirect', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    server.use(
      http.patch(`${TEST_API_V1}/auth/me/password`, () => new HttpResponse(null, { status: 204 }))
    );
    const client = createTestQueryClient();

    renderAccount('/settings/securite', client);

    await user.click(await screen.findByRole('button', { name: 'Définir' }));
    await user.type(screen.getByLabelText('Nouveau mot de passe'), 'nouveau1234');
    await user.type(screen.getByLabelText('Confirmer le nouveau mot de passe'), 'nouveau1234');
    await user.click(screen.getByRole('button', { name: 'Définir le mot de passe' }));
    expect(await screen.findByText(/mot de passe défini/i)).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Profil' }));
    await vi.advanceTimersByTimeAsync(4000);

    await waitFor(() => expect(client.getQueryData(queryKeys.auth.me)).toBeNull());
    expect(await screen.findByRole('link', { name: 'J’ai déjà un compte' })).toBeInTheDocument();
    vi.useRealTimers();
  });

  it('supprime le compte par confirmation du handle quand il n’y a pas de mot de passe', async () => {
    const user = userEvent.setup();
    let sentConfirmation: string | undefined;
    server.use(
      http.delete(`${TEST_API_V1}/auth/me`, async ({ request }) => {
        const body = (await request.json()) as { confirmation?: string };
        sentConfirmation = body.confirmation;
        return new HttpResponse(null, { status: 204 });
      })
    );

    renderAccount('/settings/securite');

    const openButton = await screen.findByRole('button', { name: 'Supprimer mon compte' });
    await user.click(openButton);

    const confirmInput = await screen.findByLabelText(
      'Saisissez votre pseudo ou votre e-mail pour confirmer'
    );
    await user.type(confirmInput, 'oauthuser');
    await user.click(screen.getByRole('button', { name: 'Supprimer définitivement' }));

    await waitFor(() => expect(sentConfirmation).toBe('oauthuser'));
    expect(await screen.findByTestId('home-marker')).toBeInTheDocument();
  });

  it('asks for a new sign-in and stays on the page when the session is too old to delete the account', async () => {
    const user = userEvent.setup();
    server.use(
      http.delete(`${TEST_API_V1}/auth/me`, () => apiErrorJson(403, 'reauthentication_required'))
    );

    renderAccount('/settings/securite');

    await user.click(await screen.findByRole('button', { name: 'Supprimer mon compte' }));
    await user.type(
      await screen.findByLabelText('Saisissez votre pseudo ou votre e-mail pour confirmer'),
      'oauthuser'
    );
    await user.click(screen.getByRole('button', { name: 'Supprimer définitivement' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Par sécurité, déconnectez-vous puis reconnectez-vous avant de réessayer.'
    );
    expect(screen.queryByTestId('home-marker')).not.toBeInTheDocument();
  });
});
