import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { setupServer } from 'msw/node';
import { http } from 'msw';
import { apiErrorJson, apiJson } from '@/mocks/apiJson';
import { TEST_API_V1 } from '@/mocks/handlers';
import { buildUserProfile } from '@/test-utils/userProfile';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { clearSessionHint, setSessionHint } from '@/features/auth/session-hint';
import { readOnboarding, saveOnboardingStep, startOnboarding } from '@/features/auth/welcome';
import {
  isPushSupported,
  usePushNotifications,
} from '@/features/notifications/hooks/usePushNotifications';
import {
  isIosRuntime,
  isStandaloneRuntime,
  usePwaInstall,
  usePwaInstallClick,
} from '@/shared/hooks/usePwaInstall';
import type { UserProfile } from '@/features/auth/types';
import OnboardingPage from './OnboardingPage';

vi.mock('@/features/notifications/hooks/usePushNotifications', () => ({
  isPushSupported: vi.fn(() => false),
  usePushNotifications: vi.fn(),
}));

vi.mock('@/shared/hooks/usePwaInstall', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/shared/hooks/usePwaInstall')>();
  return {
    ...actual,
    isIosRuntime: vi.fn(() => false),
    isStandaloneRuntime: vi.fn(() => false),
    usePwaInstall: vi.fn(),
    usePwaInstallClick: vi.fn(),
  };
});

const lea = buildUserProfile({ displayName: 'Léa Moreau', handle: 'lea-moreau' });

const installClick = vi.fn().mockResolvedValue(undefined);
const subscribe = vi.fn().mockResolvedValue(undefined);

function pushState(overrides: Partial<ReturnType<typeof usePushNotifications>> = {}) {
  return {
    supported: true,
    permission: 'default' as const,
    subscribed: false,
    loading: false,
    error: null,
    subscribe,
    unsubscribe: vi.fn(),
    ...overrides,
  };
}

type InstallMode = 'native' | 'ios' | 'generic' | null;

function installModeOf(install: boolean, iosBrowser: boolean): InstallMode {
  if (iosBrowser) return 'ios';
  return install ? 'native' : 'generic';
}

function installCan(mode: InstallMode) {
  vi.mocked(usePwaInstall).mockReturnValue({
    shouldShow: mode !== null,
    mode,
    promptInstall: vi.fn(),
  });
  vi.mocked(usePwaInstallClick).mockReturnValue({
    shouldShow: mode !== null,
    mode,
    guideOpen: false,
    guideMode: mode === 'ios' ? 'ios' : 'generic',
    onClick: installClick,
    closeGuide: vi.fn(),
  });
}

function deviceCan({
  push = false,
  iosBrowser = false,
  install = false,
}: { push?: boolean; iosBrowser?: boolean; install?: boolean } = {}) {
  vi.mocked(isPushSupported).mockReturnValue(push);
  vi.mocked(isIosRuntime).mockReturnValue(iosBrowser);
  vi.mocked(isStandaloneRuntime).mockReturnValue(false);
  installCan(installModeOf(install, iosBrowser));
}

function renderOnboarding(path = '/bienvenue') {
  return render(
    <AppTestProviders>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/bienvenue" element={<OnboardingPage />} />
          <Route path="/" element={<h1>Accueil</h1>} />
          <Route path="/listes" element={<h1>Mes listes</h1>} />
          <Route path="/new" element={<h1>Nouvelle soirée</h1>} />
          <Route path="/e/:slug" element={<h1>Soirée invitée</h1>} />
        </Routes>
      </MemoryRouter>
    </AppTestProviders>
  );
}

describe('OnboardingPage (MSW)', () => {
  const server = setupServer();
  let me: UserProfile;
  let patches: Record<string, unknown>[];

  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  afterEach(() => {
    server.resetHandlers();
    localStorage.clear();
    clearSessionHint();
    vi.clearAllMocks();
  });
  afterAll(() => server.close());

  beforeEach(() => {
    localStorage.setItem('moviepicker-locale', 'fr');
    setSessionHint();
    startOnboarding();
    deviceCan();
    vi.mocked(usePushNotifications).mockReturnValue(pushState());
    me = lea;
    patches = [];
    server.use(
      http.get(`${TEST_API_V1}/auth/me`, () => apiJson<'UserProfileResponse'>(me)),
      http.patch(`${TEST_API_V1}/auth/me`, async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>;
        patches.push(body);
        me = { ...me, ...body };
        return apiJson<'UserProfileResponse'>(me);
      })
    );
  });

  async function heading(name: string | RegExp) {
    return screen.findByRole('heading', { level: 1, name });
  }

  describe('who gets in', () => {
    it('sends a signed-out visitor home', async () => {
      clearSessionHint();
      server.use(http.get(`${TEST_API_V1}/auth/me`, () => apiErrorJson(401, 'unauthorized')));

      renderOnboarding();

      expect(await heading('Accueil')).toBeInTheDocument();
    });

    it('sends an account with no onboarding left where it was heading', async () => {
      localStorage.removeItem('mp.onboarding');

      renderOnboarding('/bienvenue?returnTo=%2Flistes');

      expect(await heading('Mes listes')).toBeInTheDocument();
    });
  });

  describe('steps', () => {
    it('starts with the name, among the steps this device can do', async () => {
      renderOnboarding();

      expect(await heading('Votre nom et votre pseudo')).toBeInTheDocument();
      expect(screen.getByText('Étape 1 sur 5')).toBeInTheDocument();
      expect(screen.getByLabelText('Nom affiché')).toHaveValue('Léa Moreau');
      expect(screen.getByLabelText('Pseudo')).toHaveValue('lea-moreau');
      expect(screen.queryByText(/L’adresse de votre profil/)).not.toBeInTheDocument();
    });

    it('counts the notifications and the installation when the device offers them', async () => {
      deviceCan({ push: true, install: true });

      renderOnboarding();

      expect(await screen.findByText('Étape 1 sur 7')).toBeInTheDocument();
    });

    it('leaves out the installation where the browser can only explain it', async () => {
      deviceCan({ push: true });

      renderOnboarding();

      expect(await screen.findByText('Étape 1 sur 6')).toBeInTheDocument();
    });

    it('drops the installation once the app turns out to be installed already', async () => {
      deviceCan({ push: true, install: true });
      const { rerender } = renderOnboarding();
      await screen.findByText('Étape 1 sur 7');

      installCan(null);
      rerender(
        <AppTestProviders>
          <MemoryRouter initialEntries={['/bienvenue']}>
            <Routes>
              <Route path="/bienvenue" element={<OnboardingPage />} />
            </Routes>
          </MemoryRouter>
        </AppTestProviders>
      );

      expect(await screen.findByText('Étape 1 sur 6')).toBeInTheDocument();
    });

    it('moves on by one step only on a double click', async () => {
      const user = userEvent.setup();
      renderOnboarding();
      await heading('Votre nom et votre pseudo');

      await user.dblClick(screen.getByRole('button', { name: 'Passer' }));

      expect(await heading('Votre photo')).toBeInTheDocument();
    });

    it('asks an invited account for its name only, then takes it to the night', async () => {
      const user = userEvent.setup();
      renderOnboarding('/bienvenue?returnTo=%2Fe%2Fsoiree');
      await heading('Votre nom et votre pseudo');

      expect(screen.queryByText(/Étape/)).not.toBeInTheDocument();
      expect(screen.queryByRole('link', { name: 'Terminer plus tard' })).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Continuer' }));

      expect(await heading('Soirée invitée')).toBeInTheDocument();
      expect(readOnboarding()).toEqual({ step: 'photo' });
    });

    it('resumes at the step it was left on', async () => {
      saveOnboardingStep('settings');

      renderOnboarding();

      expect(await heading('Vos réglages')).toBeInTheDocument();
      expect(screen.getByText('Étape 4 sur 5')).toBeInTheDocument();
    });

    it('skips a step without saving anything, and remembers the next one', async () => {
      const user = userEvent.setup();
      renderOnboarding();
      await heading('Votre nom et votre pseudo');

      await user.clear(screen.getByLabelText('Nom affiché'));
      await user.type(screen.getByLabelText('Nom affiché'), 'Autre nom');
      await user.click(screen.getByRole('button', { name: 'Passer' }));

      expect(await heading('Votre photo')).toBeInTheDocument();
      expect(patches).toEqual([]);
      expect(readOnboarding()).toEqual({ step: 'photo' });
    });

    it('lets the user finish later without ending the onboarding', async () => {
      const user = userEvent.setup();
      renderOnboarding('/bienvenue?returnTo=%2Flistes');
      await heading('Votre nom et votre pseudo');

      await user.click(screen.getByRole('link', { name: 'Terminer plus tard' }));

      expect(await heading('Mes listes')).toBeInTheDocument();
      expect(readOnboarding()).toEqual({ step: null });
    });
  });

  describe('name step', () => {
    it('saves only the name when the handle is unchanged, then moves on', async () => {
      const user = userEvent.setup();
      renderOnboarding();
      await heading('Votre nom et votre pseudo');

      await user.clear(screen.getByLabelText('Nom affiché'));
      await user.type(screen.getByLabelText('Nom affiché'), 'Léa M.');
      await user.click(screen.getByRole('button', { name: 'Continuer' }));

      expect(await heading('Votre photo')).toBeInTheDocument();
      expect(patches).toEqual([{ displayName: 'Léa M.' }]);
      expect(readOnboarding()).toEqual({ step: 'photo' });
    });

    it('moves on without saving when nothing changed', async () => {
      const user = userEvent.setup();
      renderOnboarding();
      await heading('Votre nom et votre pseudo');

      await user.click(screen.getByRole('button', { name: 'Continuer' }));

      expect(await heading('Votre photo')).toBeInTheDocument();
      expect(patches).toEqual([]);
    });

    it('refuses an empty name and stays on the step', async () => {
      const user = userEvent.setup();
      renderOnboarding();
      await heading('Votre nom et votre pseudo');

      await user.clear(screen.getByLabelText('Nom affiché'));
      await user.click(screen.getByRole('button', { name: 'Continuer' }));

      expect(await screen.findByText('Le nom affiché est requis.')).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
        'Votre nom et votre pseudo'
      );
      expect(patches).toEqual([]);
    });

    it('refuses an empty handle under its own field', async () => {
      const user = userEvent.setup();
      renderOnboarding();
      await heading('Votre nom et votre pseudo');

      await user.clear(screen.getByLabelText('Pseudo'));
      await user.click(screen.getByRole('button', { name: 'Continuer' }));

      expect(await screen.findByText('Le pseudo est requis.')).toBeInTheDocument();
      expect(screen.getByLabelText('Pseudo')).toHaveAttribute('aria-invalid', 'true');
      expect(patches).toEqual([]);
    });

    it('says a free handle is available and takes it with the new name', async () => {
      const user = userEvent.setup();
      server.use(
        http.get(`${TEST_API_V1}/users/me/handle-availability`, () =>
          apiJson<'HandleAvailabilityResponse'>({ handle: 'leam', available: true, reason: null })
        )
      );
      renderOnboarding();
      await heading('Votre nom et votre pseudo');

      await user.clear(screen.getByLabelText('Pseudo'));
      await user.type(screen.getByLabelText('Pseudo'), 'LeaM');

      expect(await screen.findByText('Disponible')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Continuer' }));

      expect(await heading('Votre photo')).toBeInTheDocument();
      expect(patches).toEqual([{ handle: 'leam' }]);
    });

    it('says a handle is taken and does not move on', async () => {
      const user = userEvent.setup();
      server.use(
        http.get(`${TEST_API_V1}/users/me/handle-availability`, () =>
          apiJson<'HandleAvailabilityResponse'>({
            handle: 'bob',
            available: false,
            reason: 'handle_taken',
          })
        )
      );
      renderOnboarding();
      await heading('Votre nom et votre pseudo');

      await user.clear(screen.getByLabelText('Pseudo'));
      await user.type(screen.getByLabelText('Pseudo'), 'bob');
      expect(await screen.findByText('Ce pseudo est déjà pris.')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Continuer' }));

      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
        'Votre nom et votre pseudo'
      );
      expect(patches).toEqual([]);
    });

    it('stays on the step and says why when the server refuses the handle', async () => {
      const user = userEvent.setup();
      server.use(
        http.get(`${TEST_API_V1}/users/me/handle-availability`, () =>
          apiJson<'HandleAvailabilityResponse'>({ handle: 'sam', available: true, reason: null })
        ),
        http.patch(`${TEST_API_V1}/auth/me`, () => apiErrorJson(409, 'handle_taken'))
      );
      renderOnboarding();
      await heading('Votre nom et votre pseudo');

      await user.clear(screen.getByLabelText('Pseudo'));
      await user.type(screen.getByLabelText('Pseudo'), 'sam');
      await screen.findByText('Disponible');
      await user.click(screen.getByRole('button', { name: 'Continuer' }));

      expect(await screen.findByText('Ce pseudo est déjà pris.')).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
        'Votre nom et votre pseudo'
      );
    });
  });

  describe('photo step', () => {
    it('lays the characters flat in the page, without frames, and saves a portrait at once', async () => {
      const user = userEvent.setup();
      saveOnboardingStep('photo');
      renderOnboarding();
      await heading('Votre photo');

      expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
        'Personnages',
        'Ma photo',
      ]);
      expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
      await user.click(screen.getByRole('radio', { name: 'Le pingouin, Animaux' }));

      await waitFor(() => expect(patches).toHaveLength(1));
      expect(patches[0]).toHaveProperty('avatarId');
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Votre photo');
    });
    it('holds the step while the chosen picture is being saved', async () => {
      const user = userEvent.setup();
      let answer: () => void = () => undefined;
      server.use(
        http.patch(`${TEST_API_V1}/auth/me`, async ({ request }) => {
          const body = (await request.json()) as Record<string, unknown>;
          await new Promise<void>((resolve) => {
            answer = resolve;
          });
          me = { ...me, ...body };
          return apiJson<'UserProfileResponse'>(me);
        })
      );
      saveOnboardingStep('photo');
      renderOnboarding();
      await heading('Votre photo');

      await user.click(screen.getByRole('radio', { name: 'Le pingouin, Animaux' }));

      await waitFor(() => expect(screen.getByRole('button', { name: 'Continuer' })).toBeDisabled());
      expect(screen.getByRole('button', { name: 'Passer' })).toBeDisabled();
      answer();
      await waitFor(() => expect(screen.getByRole('button', { name: 'Continuer' })).toBeEnabled());
    });
  });

  describe('banner step', () => {
    it('shows the picker in the page and saves a suggestion at once', async () => {
      const user = userEvent.setup();
      const choices: Record<string, unknown>[] = [];
      server.use(
        http.put(`${TEST_API_V1}/users/me/banner`, async ({ request }) => {
          choices.push((await request.json()) as Record<string, unknown>);
          return apiJson<'UserProfileResponse'>(me);
        })
      );
      saveOnboardingStep('banner');
      renderOnboarding();
      await heading('Votre bannière');

      expect(screen.getByText('@lea-moreau')).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: 'Films' })).toHaveAttribute('aria-selected', 'true');
      await user.click(screen.getByRole('radio', { name: 'La La Land (2016)' }));

      await waitFor(() => expect(choices).toHaveLength(1));
      expect(choices[0]).toMatchObject({ source: 'film', tmdbId: 313369 });
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Votre bannière');
    });

    it('offers to remove the banner only when there is one', async () => {
      saveOnboardingStep('banner');
      me = buildUserProfile({
        ...lea,
        banner: {
          source: 'film',
          imageUrl: 'https://image.tmdb.org/t/p/w1280/nlPCdZlHtRNcF6C9hzUH4ebmV1w.jpg',
          tmdbId: 313369,
          title: 'La La Land',
        },
      });
      renderOnboarding();
      await heading('Votre bannière');

      expect(await screen.findByRole('button', { name: 'Retirer la bannière' })).toBeVisible();
    });
  });

  describe('settings step', () => {
    it('gathers the theme, the accent colour and the rating scale', async () => {
      saveOnboardingStep('settings');
      renderOnboarding();
      await heading('Vos réglages');

      expect(screen.getByRole('radiogroup', { name: 'Thème de l’interface' })).toBeInTheDocument();
      expect(screen.getByRole('radiogroup', { name: 'Couleur d’accent' })).toBeInTheDocument();
      expect(screen.getByRole('radiogroup', { name: 'Échelle des notes' })).toBeInTheDocument();
    });
  });

  describe('letterboxd step', () => {
    it('opens the Letterboxd connection', async () => {
      const user = userEvent.setup();
      saveOnboardingStep('letterboxd');
      renderOnboarding();
      await heading('Vos films Letterboxd');

      await user.click(screen.getByRole('button', { name: 'Connecter Letterboxd' }));

      expect(await screen.findByRole('dialog')).toBeInTheDocument();
    });

    it('says which account is already connected', async () => {
      saveOnboardingStep('letterboxd');
      me = buildUserProfile({ ...lea, letterboxdUsername: 'leamoreau' });
      renderOnboarding();
      await heading('Vos films Letterboxd');

      expect(await screen.findByText('Connecté à letterboxd.com/leamoreau')).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Connecter Letterboxd' })
      ).not.toBeInTheDocument();
    });
  });

  describe('notifications step', () => {
    it('lists what will be notified and turns the notifications on', async () => {
      const user = userEvent.setup();
      deviceCan({ push: true });
      saveOnboardingStep('notifications');
      renderOnboarding();
      await heading('Les notifications');

      const list = screen.getByRole('list');
      expect(
        within(list)
          .getAllByRole('listitem')
          .map((item) => item.textContent)
      ).toEqual([
        'Quelqu’un rejoint votre soirée',
        'Résultat du tirage au sort',
        'Rappel 1 heure avant la soirée',
      ]);
      await user.click(screen.getByRole('button', { name: 'Activer les notifications' }));

      expect(subscribe).toHaveBeenCalled();
    });

    it('says when the notifications are on', async () => {
      deviceCan({ push: true });
      vi.mocked(usePushNotifications).mockReturnValue(
        pushState({ subscribed: true, permission: 'granted' })
      );
      saveOnboardingStep('notifications');
      renderOnboarding();

      expect(await screen.findByText('Notifications activées')).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Activer les notifications' })
      ).not.toBeInTheDocument();
    });

    it('says when the browser blocked them', async () => {
      deviceCan({ push: true });
      vi.mocked(usePushNotifications).mockReturnValue(pushState({ permission: 'denied' }));
      saveOnboardingStep('notifications');
      renderOnboarding();

      expect(await screen.findByText(/Les notifications ont été bloquées/)).toBeInTheDocument();
    });

    it('asks an iPhone browser once to add the app, which also brings the notifications', async () => {
      deviceCan({ iosBrowser: true });
      saveOnboardingStep('notifications');
      renderOnboarding();

      expect(await heading('Installer l’app')).toBeInTheDocument();
      expect(screen.getByText('Étape 6 sur 6')).toBeInTheDocument();
    });
  });

  describe('install step', () => {
    it('offers to install the app', async () => {
      const user = userEvent.setup();
      deviceCan({ install: true });
      saveOnboardingStep('install');
      renderOnboarding();
      await heading('Installer l’app');

      await user.click(screen.getByRole('button', { name: 'Installer l’app' }));

      expect(installClick).toHaveBeenCalled();
    });
  });

  describe('end', () => {
    it('ends the onboarding after the last step and welcomes the user', async () => {
      const user = userEvent.setup();
      saveOnboardingStep('letterboxd');
      renderOnboarding();
      await heading('Vos films Letterboxd');

      await user.click(screen.getByRole('button', { name: 'Terminer' }));

      expect(await heading(/^Bienvenue, Léa Moreau\s!$/)).toBeInTheDocument();
      expect(readOnboarding()).toBeNull();
      expect(screen.getByRole('link', { name: 'Explorer les films' })).toHaveAttribute('href', '/');
    });

    it('offers to create the first movie night', async () => {
      const user = userEvent.setup();
      saveOnboardingStep('letterboxd');
      renderOnboarding();
      await heading('Vos films Letterboxd');
      await user.click(screen.getByRole('button', { name: 'Terminer' }));

      await user.click(await screen.findByRole('button', { name: 'Créer ma première soirée' }));

      expect(await heading('Nouvelle soirée')).toBeInTheDocument();
    });

    it('goes on to where the user was heading', async () => {
      const user = userEvent.setup();
      saveOnboardingStep('letterboxd');
      renderOnboarding('/bienvenue?returnTo=%2Flistes');
      await heading('Vos films Letterboxd');
      await user.click(screen.getByRole('button', { name: 'Terminer' }));

      await heading(/^Bienvenue, Léa Moreau\s!$/);
      expect(
        screen.queryByRole('button', { name: 'Créer ma première soirée' })
      ).not.toBeInTheDocument();
      await user.click(screen.getByRole('link', { name: 'Continuer' }));

      expect(await heading('Mes listes')).toBeInTheDocument();
    });
  });
});
