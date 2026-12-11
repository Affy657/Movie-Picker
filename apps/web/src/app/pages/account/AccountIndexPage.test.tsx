import { describe, it, expect, beforeAll, afterEach, afterAll, beforeEach, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { setupServer } from 'msw/node';
import { http } from 'msw';
import { apiJson } from '@/mocks/apiJson';
import { buildUserProfile } from '@/test-utils/userProfile';
import AccountPage from '@/app/pages/account/AccountPage';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { TEST_API_V1 } from '@/mocks/handlers';
import { setSessionHint } from '@/features/auth/session-hint';

const ME = buildUserProfile({
  userId: 'u-index',
  displayName: 'Idx',
  emailMasked: 'i***@test.local',
  uiTheme: 'light',
  accentColor: 'default',
  handle: 'idx',
  bio: null,
  isProfilePublic: true,
  avatarId: 'alpha',
  letterboxdPendingReconciliationCount: 2,
});

function stubMatchMedia(matches: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

function renderAccount(path = '/settings') {
  return render(
    <AppTestProviders>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/settings/*" element={<AccountPage />} />
        </Routes>
      </MemoryRouter>
    </AppTestProviders>
  );
}

describe('AccountIndexPage (MSW)', () => {
  const server = setupServer();

  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  beforeEach(() => {
    setSessionHint();
    server.use(http.get(`${TEST_API_V1}/auth/me`, () => apiJson<'UserProfileResponse'>(ME)));
  });
  afterEach(() => {
    server.resetHandlers();
  });
  afterAll(() => server.close());

  it('opens the profile on a computer, inside the settings menu', async () => {
    stubMatchMedia(false);

    renderAccount();

    expect(
      await screen.findByRole('heading', { name: 'Profil', level: 2 }, { timeout: 8000 })
    ).toBeInTheDocument();
    const rubrics = screen.getByRole('navigation', { name: 'Rubriques des paramètres' });
    expect(within(rubrics).getByRole('link', { name: 'Profil' })).toHaveAttribute(
      'aria-current',
      'page'
    );
  });

  it('lists the seven sections in the settings menu on a computer', async () => {
    stubMatchMedia(false);

    renderAccount('/settings/apparence');

    const rubrics = await screen.findByRole(
      'navigation',
      { name: 'Rubriques des paramètres' },
      { timeout: 8000 }
    );
    expect(
      within(rubrics)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href'))
    ).toEqual([
      '/settings/profil',
      '/settings/apparence',
      '/settings/notifications',
      '/settings/contenu',
      '/settings/securite',
      '/settings/letterboxd',
      '/settings/donnees',
    ]);
  });

  it.each([
    ['/settings/preferences', 'Apparence'],
    ['/settings/integrations', 'Letterboxd'],
    ['/settings/integrations?oauthLinked=github', 'Connexion et sécurité'],
    ['/settings/inconnue', 'Profil'],
  ])('sends the former address %s to the %s section', async (path, heading) => {
    stubMatchMedia(false);

    renderAccount(path);

    expect(
      await screen.findByRole('heading', { name: heading, level: 2 }, { timeout: 8000 })
    ).toBeInTheDocument();
  });

  it('keeps the banner of a freshly linked provider on the security section', async () => {
    stubMatchMedia(false);
    server.use(
      http.get(`${TEST_API_V1}/auth/me`, () =>
        apiJson<'UserProfileResponse'>({ ...ME, linkedProviders: ['github'] })
      )
    );

    renderAccount('/settings/integrations?oauthLinked=github');

    expect(
      await screen.findByText('GitHub est maintenant lié à votre compte.')
    ).toBeInTheDocument();
  });

  it('affiche un index de rubriques sur mobile', async () => {
    stubMatchMedia(true);

    renderAccount();

    expect(await screen.findByText('Idx')).toBeInTheDocument();
    for (const name of [
      'Profil',
      'Apparence',
      'Notifications',
      'Contenu sensible',
      'Connexion et sécurité',
    ]) {
      expect(screen.getByRole('link', { name })).toBeInTheDocument();
    }
    expect(screen.getByRole('link', { name: 'Letterboxd, action requise' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Données et compte' })).toBeInTheDocument();
  });

  it('links to my public profile on mobile while it is public', async () => {
    stubMatchMedia(true);

    renderAccount();

    expect(await screen.findByRole('link', { name: 'Voir mon profil public' })).toHaveAttribute(
      'href',
      '/u/idx'
    );
  });

  it('offers no link to my profile on mobile while it is private, since it would lead to a 404', async () => {
    stubMatchMedia(true);
    server.use(
      http.get(`${TEST_API_V1}/auth/me`, () =>
        apiJson<'UserProfileResponse'>({ ...ME, isProfilePublic: false })
      )
    );

    renderAccount();

    expect(await screen.findByText('Idx')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Voir mon profil public' })).not.toBeInTheDocument();
  });

  it('flags the security section on mobile while my address is not confirmed', async () => {
    stubMatchMedia(true);
    server.use(
      http.get(`${TEST_API_V1}/auth/me`, () =>
        apiJson<'UserProfileResponse'>({
          ...ME,
          letterboxdPendingReconciliationCount: 0,
          emailVerifiedAt: null,
        })
      )
    );

    renderAccount();

    expect(
      await screen.findByRole('link', { name: /connexion et sécurité.*action requise/i })
    ).toBeInTheDocument();
    expect(screen.getAllByText(', action requise')).toHaveLength(1);
  });
});
