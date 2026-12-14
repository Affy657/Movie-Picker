import { describe, it, expect, beforeAll, afterEach, afterAll, beforeEach, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { setupServer } from 'msw/node';
import { http } from 'msw';
import { apiErrorJson, apiJson } from '@/mocks/apiJson';
import type { UserProfile } from '@/features/auth/types';
import { buildUserProfile } from '@/test-utils/userProfile';
import AccountPage from '@/app/pages/account/AccountPage';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { TEST_API_V1, authMeGuestHandler } from '@/mocks/handlers';
import { removeVibrate, stubVibrate } from '@/test-utils/motion';
import { stubMatchMedia } from '@/test-utils/matchMedia';

function renderAccount(initialPath = '/settings') {
  return render(
    <AppTestProviders>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route path="/settings/*" element={<AccountPage />} />
        </Routes>
      </MemoryRouter>
    </AppTestProviders>
  );
}

describe('AccountPage (MSW)', () => {
  const server = setupServer();

  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  beforeEach(() => {
    localStorage.setItem('moviepicker-locale', 'fr');
    localStorage.setItem('moviepicker-ui-preference', 'light');
  });
  afterEach(() => {
    server.resetHandlers();
    vi.unstubAllGlobals();
  });
  afterAll(() => server.close());

  it('shows the preferences (language and theme) and sends uiTheme to the profile PATCH', async () => {
    const user = userEvent.setup();
    let patchedTheme: string | undefined;

    server.use(
      http.get(`${TEST_API_V1}/auth/me`, () =>
        apiJson<'UserProfileResponse'>(
          buildUserProfile({
            userId: 'u-acc',
            displayName: 'Pat',
            emailMasked: 'p***@test.local',
            uiTheme: 'light',
            accentColor: 'default',
          })
        )
      ),
      http.patch(`${TEST_API_V1}/auth/me`, async ({ request }) => {
        const body = (await request.json()) as Pick<UserProfile, 'uiTheme'>;
        patchedTheme = body.uiTheme;
        return apiJson<'UserProfileResponse'>(
          buildUserProfile({
            userId: 'u-acc',
            displayName: 'Pat',
            emailMasked: 'p***@test.local',
            uiTheme: body.uiTheme ?? 'light',
          })
        );
      })
    );

    renderAccount('/settings/apparence');

    expect(await screen.findByRole('heading', { name: 'Apparence' })).toBeInTheDocument();

    const darkRadio = await screen.findByRole('radio', { name: /sombre/i });
    await user.click(darkRadio);
    await waitFor(() => expect(patchedTheme).toBe('dark'));
  });

  it('shows the Paramètres title above the rubrics on a computer', async () => {
    server.use(
      http.get(`${TEST_API_V1}/auth/me`, () =>
        apiJson<'UserProfileResponse'>(buildUserProfile({ userId: 'u-acc', displayName: 'Pat' }))
      )
    );

    renderAccount('/settings/apparence');

    const title = await screen.findByRole('heading', { name: 'Paramètres', level: 1 });
    expect(title).not.toHaveClass('visually-hidden');
  });

  it('on a phone: the title shows on the rubric list, the back link names it on a rubric', async () => {
    stubMatchMedia((query) => query.includes('max-width'));
    server.use(
      http.get(`${TEST_API_V1}/auth/me`, () =>
        apiJson<'UserProfileResponse'>(buildUserProfile({ userId: 'u-acc', displayName: 'Pat' }))
      )
    );

    const { unmount } = renderAccount('/settings');
    expect(await screen.findByRole('heading', { name: 'Paramètres', level: 1 })).not.toHaveClass(
      'visually-hidden'
    );
    unmount();

    renderAccount('/settings/apparence');
    expect(await screen.findByRole('heading', { name: 'Paramètres', level: 1 })).toHaveClass(
      'visually-hidden'
    );
  });

  it('turns vibrations off on a phone that vibrates, and keeps the choice', async () => {
    const user = userEvent.setup();
    const vibrate = stubVibrate();
    server.use(
      http.get(`${TEST_API_V1}/auth/me`, () =>
        apiJson<'UserProfileResponse'>(buildUserProfile({ userId: 'u-acc', displayName: 'Pat' }))
      )
    );

    renderAccount('/settings/apparence');

    const vibrations = await screen.findByRole('switch', { name: /vibrations/i });
    expect(vibrations).toBeChecked();
    await user.click(vibrations);
    expect(vibrations).not.toBeChecked();
    expect(localStorage.getItem('mp.haptics')).toBe('off');

    await user.click(vibrations);
    expect(vibrations).toBeChecked();
    expect(vibrate).toHaveBeenCalledTimes(1);
    removeVibrate();
    localStorage.removeItem('mp.haptics');
  });

  it('offers no vibration setting on a device that cannot vibrate', async () => {
    server.use(
      http.get(`${TEST_API_V1}/auth/me`, () =>
        apiJson<'UserProfileResponse'>(buildUserProfile({ userId: 'u-acc', displayName: 'Pat' }))
      )
    );

    renderAccount('/settings/apparence');

    expect(await screen.findByRole('heading', { name: 'Apparence' })).toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: /vibrations/i })).not.toBeInTheDocument();
  });

  it('lets me pick my colour in the appearance', async () => {
    server.use(
      http.get(`${TEST_API_V1}/auth/me`, () =>
        apiJson<'UserProfileResponse'>(
          buildUserProfile({
            userId: 'u-acc',
            displayName: 'Pat',
            emailMasked: 'p***@test.local',
            uiTheme: 'light',
            accentColor: 'teal',
            handle: 'pat',
          })
        )
      )
    );

    renderAccount('/settings/apparence');

    const colours = await screen.findByRole('radiogroup', { name: 'Couleur d’accent' });
    expect(within(colours).getByRole('radio', { name: 'Turquoise' })).toBeInTheDocument();
  });

  it('shows the rating scale and sends ratingScale to the profile PATCH', async () => {
    const user = userEvent.setup();
    let patchedRatingScale: string | undefined;

    server.use(
      http.get(`${TEST_API_V1}/auth/me`, () =>
        apiJson<'UserProfileResponse'>(
          buildUserProfile({
            userId: 'u-acc',
            displayName: 'Pat',
            emailMasked: 'p***@test.local',
            uiTheme: 'light',
            accentColor: 'default',
            ratingScale: 'five',
          })
        )
      ),
      http.patch(`${TEST_API_V1}/auth/me`, async ({ request }) => {
        const body = (await request.json()) as Pick<UserProfile, 'ratingScale'>;
        patchedRatingScale = body.ratingScale;
        return apiJson<'UserProfileResponse'>(
          buildUserProfile({
            userId: 'u-acc',
            displayName: 'Pat',
            emailMasked: 'p***@test.local',
            uiTheme: 'light',
            accentColor: 'default',
            ratingScale: body.ratingScale ?? 'five',
          })
        );
      })
    );

    renderAccount('/settings/apparence');

    expect(await screen.findByRole('heading', { name: 'Apparence' })).toBeInTheDocument();

    const tenRadio = await screen.findByRole('radio', { name: 'Sur 10' });
    await user.click(tenRadio);
    await waitFor(() => expect(patchedRatingScale).toBe('ten'));
  });

  it('shows every trigger warning by default and hides the one I switch off', async () => {
    const user = userEvent.setup();
    let patchedHidden: string[] | undefined;
    const profile = { userId: 'u-acc', displayName: 'Pat', emailMasked: 'p***@test.local' };

    server.use(
      http.get(`${TEST_API_V1}/auth/me`, () =>
        apiJson<'UserProfileResponse'>(buildUserProfile(profile))
      ),
      http.patch(`${TEST_API_V1}/auth/me`, async ({ request }) => {
        const body = (await request.json()) as Pick<UserProfile, 'hiddenTriggerWarnings'>;
        patchedHidden = body.hiddenTriggerWarnings;
        return apiJson<'UserProfileResponse'>(
          buildUserProfile({ ...profile, hiddenTriggerWarnings: body.hiddenTriggerWarnings })
        );
      })
    );

    renderAccount('/settings/contenu');

    const section = await screen.findByRole('region', { name: 'Avertissements affichés' });
    const switches = within(section).getAllByRole('switch');
    expect(switches).toHaveLength(8);
    expect(switches.every((toggle) => toggle.getAttribute('aria-checked') === 'true')).toBe(true);

    await user.click(within(section).getByRole('switch', { name: 'Suicide' }));

    await waitFor(() => expect(patchedHidden).toEqual(['suicide']));
    expect(within(section).getByRole('switch', { name: 'Suicide' })).toHaveAttribute(
      'aria-checked',
      'false'
    );
    expect(await screen.findByText('Enregistré')).toBeInTheDocument();
  });

  it('shows again a trigger warning I had hidden', async () => {
    const user = userEvent.setup();
    let patchedHidden: string[] | undefined;
    const profile = {
      userId: 'u-acc',
      displayName: 'Pat',
      emailMasked: 'p***@test.local',
      hiddenTriggerWarnings: ['animalDeath', 'vomiting'] as UserProfile['hiddenTriggerWarnings'],
    };

    server.use(
      http.get(`${TEST_API_V1}/auth/me`, () =>
        apiJson<'UserProfileResponse'>(buildUserProfile(profile))
      ),
      http.patch(`${TEST_API_V1}/auth/me`, async ({ request }) => {
        const body = (await request.json()) as Pick<UserProfile, 'hiddenTriggerWarnings'>;
        patchedHidden = body.hiddenTriggerWarnings;
        return apiJson<'UserProfileResponse'>(
          buildUserProfile({ ...profile, hiddenTriggerWarnings: body.hiddenTriggerWarnings })
        );
      })
    );

    renderAccount('/settings/contenu');

    const animalDeath = await screen.findByRole('switch', { name: 'Mort d’un animal' });
    expect(animalDeath).toHaveAttribute('aria-checked', 'false');

    await user.click(animalDeath);

    await waitFor(() => expect(patchedHidden).toEqual(['vomiting']));
  });

  it('hides every trigger warning at once, then shows them all again', async () => {
    const user = userEvent.setup();
    const patches: (string[] | undefined)[] = [];
    let hidden: UserProfile['hiddenTriggerWarnings'] = [];
    const profile = { userId: 'u-acc', displayName: 'Pat', emailMasked: 'p***@test.local' };

    server.use(
      http.get(`${TEST_API_V1}/auth/me`, () =>
        apiJson<'UserProfileResponse'>(
          buildUserProfile({ ...profile, hiddenTriggerWarnings: hidden })
        )
      ),
      http.patch(`${TEST_API_V1}/auth/me`, async ({ request }) => {
        const body = (await request.json()) as Pick<UserProfile, 'hiddenTriggerWarnings'>;
        patches.push(body.hiddenTriggerWarnings);
        hidden = body.hiddenTriggerWarnings ?? [];
        return apiJson<'UserProfileResponse'>(
          buildUserProfile({ ...profile, hiddenTriggerWarnings: hidden })
        );
      })
    );

    renderAccount('/settings/contenu');

    await user.click(await screen.findByRole('button', { name: 'Tout masquer' }));
    await waitFor(() => expect(patches[0]).toHaveLength(8));
    await user.click(await screen.findByRole('button', { name: 'Tout afficher' }));
    await waitFor(() => expect(patches[1]).toEqual([]));
  });

  it('does not show the rating scale control for a signed-out visitor', async () => {
    server.use(authMeGuestHandler);

    renderAccount();

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Paramètres' })).toBeInTheDocument();
    });

    expect(screen.queryByText('Échelle des notes')).not.toBeInTheDocument();
    expect(screen.queryByText('Trigger warnings')).not.toBeInTheDocument();
  });

  it('offers a visitor to create an account first, then to sign in, back to the settings', async () => {
    server.use(authMeGuestHandler);

    renderAccount();

    const nav = await screen.findByRole('navigation', { name: 'Connexion et inscription' });
    const links = within(nav).getAllByRole('link');
    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Créer un compte', `/register?returnTo=${encodeURIComponent('/settings')}`],
      ['J’ai déjà un compte', `/login?returnTo=${encodeURIComponent('/settings')}`],
    ]);
  });

  it('failed session check: retry screen instead of the signed-out settings', async () => {
    localStorage.setItem('mp.session-hint', '1');
    server.use(http.get(`${TEST_API_V1}/auth/me`, () => apiErrorJson(503, 'internal_error')));

    renderAccount();

    expect(
      await screen.findByRole('button', { name: /^réessayer$/i }, { timeout: 12000 })
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Se connecter' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /retour à l.accueil/i })).toHaveAttribute('href', '/');
  });

  it('sends an unknown section to the profile without stacking segments', async () => {
    server.use(
      http.get(`${TEST_API_V1}/auth/me`, () =>
        apiJson<'UserProfileResponse'>(
          buildUserProfile({
            userId: 'u-acc',
            displayName: 'Pat',
            emailMasked: 'p***@test.local',
            uiTheme: 'light',
            accentColor: 'default',
          })
        )
      )
    );

    render(
      <AppTestProviders>
        <MemoryRouter initialEntries={['/settings/account']}>
          <Routes>
            <Route path="/settings/*" element={<AccountPage />} />
          </Routes>
          <LocationProbe />
        </MemoryRouter>
      </AppTestProviders>
    );

    expect(await screen.findByRole('heading', { name: 'Profil' })).toBeInTheDocument();
    expect(screen.getByTestId('location').textContent).toBe('/settings/profil');
  });
});

function LocationProbe() {
  const location = useLocation();
  return <span data-testid="location">{location.pathname}</span>;
}
