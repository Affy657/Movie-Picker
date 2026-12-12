import { Suspense } from 'react';
import { describe, it, expect, beforeAll, afterEach, afterAll, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { setupServer } from 'msw/node';
import { http } from 'msw';
import { apiJson } from '@/mocks/apiJson';
import { buildPublicProfile } from '@/test-utils/publicProfile';
import { buildUserProfile } from '@/test-utils/userProfile';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { AppRoutes } from '@/app/App';
import brandStyles from '@/shared/brand/Brand.module.css';
import {
  authMeGuestHandler,
  createEventDetailHandlers,
  createListJoinHandlers,
  createPublicListsHandlers,
  createUserStatsHandler,
  TEST_API_V1,
} from '@/mocks/handlers';

function renderRoutes(initialEntries: string[]) {
  return render(
    <AppTestProviders>
      <MemoryRouter initialEntries={initialEntries}>
        <Suspense fallback={<p>Loading…</p>}>
          <AppRoutes />
        </Suspense>
      </MemoryRouter>
    </AppTestProviders>
  );
}

const authedUserHandler = http.get(`${TEST_API_V1}/auth/me`, () =>
  apiJson<'UserProfileResponse'>(
    buildUserProfile({
      userId: 'u1',
      displayName: 'Alice',
      emailMasked: 'a***@test.local',
      uiTheme: 'system',
      accentColor: 'default',
      handle: 'alice',
      isProfilePublic: true,
    })
  )
);

describe('App (routes)', () => {
  const server = setupServer();

  beforeAll(() => server.listen({ onUnhandledFrame: 'bypass' }));
  afterEach(() => {
    server.resetHandlers();
    vi.restoreAllMocks();
  });
  afterAll(() => server.close());

  describe('visiteur anonyme', () => {
    it("route /decouvrir affiche la landing publique avec les CTA d'authentification", async () => {
      server.use(authMeGuestHandler);
      renderRoutes(['/decouvrir']);
      expect(
        await screen.findByRole(
          'heading',
          { name: /choisissez le film de la soirée/i, level: 1 },
          { timeout: 20000 }
        )
      ).toBeInTheDocument();
      const main = screen.getByRole('main');
      for (const link of within(main).getAllByRole('link', { name: /^se connecter$/i })) {
        expect(link).toHaveAttribute('href', '/login');
      }
      for (const link of within(main).getAllByRole('link', { name: /^créer un compte$/i })) {
        expect(link).toHaveAttribute('href', '/register');
      }
    });

    it('AppShell : la landing remplace la navigation applicative par ses ancres', async () => {
      server.use(authMeGuestHandler);
      renderRoutes(['/decouvrir']);
      await screen.findByRole(
        'heading',
        { name: /choisissez le film de la soirée/i, level: 1 },
        { timeout: 20000 }
      );
      const banner = screen.getByRole('banner');
      expect(within(banner).getByRole('link', { name: /comment ça marche/i })).toHaveAttribute(
        'href',
        '#parcours'
      );
      expect(
        within(banner).queryByRole('link', { name: /^mes soirées$/i })
      ).not.toBeInTheDocument();
      expect(screen.getAllByRole('navigation', { name: /navigation principale/i })).toHaveLength(1);
    });

    it('AppShell: the header clap plays once when the pointer enters the brand, and again on the next visit', async () => {
      server.use(authMeGuestHandler);
      renderRoutes(['/decouvrir']);
      await screen.findByRole(
        'heading',
        { name: /choisissez le film de la soirée/i, level: 1 },
        { timeout: 20000 }
      );
      const brand = within(screen.getByRole('banner')).getByRole('link', {
        name: 'Movie Picker, accueil',
      });
      const mark = brand.querySelector('svg')!;
      expect(mark).not.toHaveClass(brandStyles.animated!);

      fireEvent.pointerEnter(brand, { pointerType: 'mouse' });
      expect(mark).toHaveClass(brandStyles.animated!, brandStyles.once!);

      fireEvent.pointerEnter(brand, { pointerType: 'mouse' });
      expect(mark).toHaveClass(brandStyles.once!);

      fireEvent.animationEnd(mark.querySelector(`.${brandStyles.bar}`)!);
      expect(mark).not.toHaveClass(brandStyles.animated!);

      fireEvent.pointerEnter(brand, { pointerType: 'mouse' });
      expect(mark).toHaveClass(brandStyles.once!);
    });

    it('AppShell: a tap on the brand leaves the header clap still', async () => {
      server.use(authMeGuestHandler);
      renderRoutes(['/decouvrir']);
      await screen.findByRole(
        'heading',
        { name: /choisissez le film de la soirée/i, level: 1 },
        { timeout: 20000 }
      );
      const brand = within(screen.getByRole('banner')).getByRole('link', {
        name: 'Movie Picker, accueil',
      });
      const mark = brand.querySelector('svg')!;

      fireEvent.pointerEnter(brand, { pointerType: 'touch' });

      expect(mark).not.toHaveClass(brandStyles.animated!);
    });

    it("route / affiche la home d'exploration, plus la landing", async () => {
      server.use(authMeGuestHandler);
      renderRoutes(['/']);
      expect(
        await screen.findByRole(
          'heading',
          { name: /on regarde ce soir/i, level: 1 },
          { timeout: 20000 }
        )
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('heading', { name: /choisissez le film de la soirée/i })
      ).not.toBeInTheDocument();
    });

    it('AppShell: a visitor explores from the header and reaches the landing through the footer', async () => {
      server.use(authMeGuestHandler);
      renderRoutes(['/']);
      await screen.findByRole(
        'heading',
        { name: /on regarde ce soir/i, level: 1 },
        { timeout: 20000 }
      );
      const banner = screen.getByRole('banner');
      expect(within(banner).getByRole('link', { name: 'Explorer' })).toHaveAttribute('href', '/');
      expect(
        within(banner).queryByRole('link', { name: /comment ça marche/i })
      ).not.toBeInTheDocument();
      const contentinfo = screen.getByRole('contentinfo');
      expect(within(contentinfo).getByRole('link', { name: /comment ça marche/i })).toHaveAttribute(
        'href',
        '/decouvrir'
      );
    });

    it.each([
      ['/new', '%2Fnew'],
      ['/my-events', '%2Fmy-events'],
      ['/watchlist', '%2Fwatchlist'],
      ['/listes', '%2Flistes'],
      ['/listes/l1', '%2Flistes%2Fl1'],
      ['/listes/films-vus', '%2Flistes%2Ffilms-vus'],
      ['/listes/enregistrees/s1', '%2Flistes%2Fenregistrees%2Fs1'],
      ['/groupes', '%2Fgroupes'],
      ['/groupes/g1', '%2Fgroupes%2Fg1'],
      ['/notifications', '%2Fnotifications'],
    ])(
      'route %s reste accessible sans compte, avec un CTA de connexion (returnTo=%s)',
      async (path, encodedReturnTo) => {
        server.use(authMeGuestHandler);
        renderRoutes([path]);
        const loginLink = await waitFor(
          () =>
            within(screen.getByRole('main')).getByRole('link', { name: /^j’ai déjà un compte$/i }),
          { timeout: 20000 }
        );
        const main = screen.getByRole('main');
        expect(loginLink).toHaveAttribute('href', `/login?returnTo=${encodedReturnTo}`);
        expect(within(main).getByRole('link', { name: /^créer un compte$/i })).toHaveAttribute(
          'href',
          `/register?returnTo=${encodedReturnTo}`
        );
        expect(screen.queryByRole('heading', { name: /^connexion$/i })).not.toBeInTheDocument();
      }
    );

    it('the list invitation link shows the list to a visitor, with a sign-in that comes back', async () => {
      server.use(
        authMeGuestHandler,
        ...createListJoinHandlers('7xK2pQ', {
          name: 'Ciné du dimanche',
          owner: { handle: 'lea', displayName: 'Léa', avatarId: '', avatarFrame: null },
          itemCount: 3,
          posterPaths: [],
          isFull: false,
          role: null,
          listId: null,
        })
      );
      renderRoutes(['/l/7xK2pQ/rejoindre']);

      expect(
        await screen.findByRole(
          'heading',
          { level: 1, name: 'Ciné du dimanche' },
          { timeout: 20000 }
        )
      ).toBeInTheDocument();
      const main = screen.getByRole('main');
      expect(within(main).getByRole('link', { name: 'J’ai déjà un compte' })).toHaveAttribute(
        'href',
        '/login?returnTo=%2Fl%2F7xK2pQ%2Frejoindre'
      );
    });

    it('the watched films route names its own page, not a created list', async () => {
      server.use(authMeGuestHandler);
      renderRoutes(['/listes/films-vus']);

      expect(
        await screen.findByRole('heading', { level: 1, name: 'Films vus' }, { timeout: 20000 })
      ).toBeInTheDocument();
    });

    it('the /settings route shows the visitor preferences with a sign-in CTA', async () => {
      server.use(authMeGuestHandler);
      renderRoutes(['/settings']);
      expect(
        await screen.findByRole('heading', { name: /^paramètres$/i, level: 1 }, { timeout: 20000 })
      ).toBeInTheDocument();
      const main = screen.getByRole('main');
      expect(within(main).getByText(/s’appliquent à cet appareil/i)).toBeInTheDocument();
      expect(within(main).queryByText(/garder vos soirées/i)).not.toBeInTheDocument();
      const [register, login] = within(
        within(main).getByRole('navigation', { name: /connexion et inscription/i })
      ).getAllByRole('link');
      expect(register).toHaveAccessibleName('Créer un compte');
      expect(register).toHaveAttribute('href', '/register?returnTo=%2Fsettings');
      expect(login).toHaveAccessibleName('J’ai déjà un compte');
      expect(login).toHaveAttribute('href', '/login?returnTo=%2Fsettings');
    });

    it.each([
      ['/mentions-legales', /mentions légales/i],
      ['/politique-de-confidentialite', /politique de confidentialité/i],
      ['/soutenir', /soutenir movie picker/i],
    ])('page %s reste accessible sans compte', async (path, heading) => {
      server.use(authMeGuestHandler);
      renderRoutes([path]);
      expect(
        await screen.findByRole('heading', { name: heading, level: 1 }, { timeout: 20000 })
      ).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: /^connexion$/i })).not.toBeInTheDocument();
    });

    it('the /e/:slug movie night is reachable without an account, with a CTA to join', async () => {
      server.use(
        authMeGuestHandler,
        ...createEventDetailHandlers({ slug: 'soiree-secrete', title: 'Soirée secrète' })
      );
      renderRoutes(['/e/soiree-secrete']);
      expect(
        await screen.findByRole('heading', { name: /soirée secrète/i }, { timeout: 20000 })
      ).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /rejoindre la soirée/i })).toBeInTheDocument();
      const main = screen.getByRole('main');
      expect(within(main).getByRole('link', { name: 'J’ai déjà un compte' })).toHaveAttribute(
        'href',
        `/login?returnTo=${encodeURIComponent('/e/soiree-secrete?rejoindre=1')}`
      );
      expect(within(main).getByRole('link', { name: /^créer un compte$/i })).toHaveAttribute(
        'href',
        `/register?returnTo=${encodeURIComponent('/e/soiree-secrete?rejoindre=1')}`
      );
      expect(screen.queryByRole('heading', { name: /^connexion$/i })).not.toBeInTheDocument();
    });

    it('profil public /u/:handle accessible sans compte', async () => {
      server.use(
        authMeGuestHandler,
        http.get(`${TEST_API_V1}/users/alice`, () =>
          apiJson<'PublicProfileResponse'>(
            buildPublicProfile({
              handle: 'alice',
              displayName: 'Alice',
              avatarId: 'alpha',
              bio: 'Grande cinéphile',
              memberSince: '2024-03-15T00:00:00Z',
              followingCount: 3,
              followersCount: 7,
              isSupporter: false,
              isFollowedByMe: null,
            })
          )
        ),
        createUserStatsHandler('alice'),
        http.get(`${TEST_API_V1}/users/alice/watched-movies`, () =>
          apiJson<'UserWatchedMoviesResponse'>({ items: [], total: null, hasMore: false })
        )
      );
      renderRoutes(['/u/alice']);
      expect(
        await screen.findByRole('heading', { name: 'Alice' }, { timeout: 20000 })
      ).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: /^connexion$/i })).not.toBeInTheDocument();
    });

    it('films vus /u/:handle/films accessible sans compte', async () => {
      server.use(
        authMeGuestHandler,
        http.get(`${TEST_API_V1}/users/alice`, () =>
          apiJson<'PublicProfileResponse'>(
            buildPublicProfile({
              handle: 'alice',
              displayName: 'Alice',
              avatarId: 'alpha',
              bio: null,
              memberSince: '2024-03-15T00:00:00Z',
              followingCount: 0,
              followersCount: 0,
              isSupporter: false,
              isFollowedByMe: null,
            })
          )
        ),
        http.get(`${TEST_API_V1}/users/alice/watched-movies`, () =>
          apiJson<'UserWatchedMoviesResponse'>({ items: [], total: null, hasMore: false })
        )
      );
      renderRoutes(['/u/alice/films']);
      expect(
        await screen.findByRole(
          'heading',
          { name: /les films vus sur movie picker par alice/i, level: 1 },
          { timeout: 20000 }
        )
      ).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: /^connexion$/i })).not.toBeInTheDocument();
    });

    it('the public lists of a member /u/:handle/listes stay readable without an account', async () => {
      server.use(
        authMeGuestHandler,
        http.get(`${TEST_API_V1}/users/alice`, () =>
          apiJson<'PublicProfileResponse'>(
            buildPublicProfile({
              handle: 'alice',
              displayName: 'Alice',
              avatarId: 'alpha',
              bio: null,
              memberSince: '2024-03-15T00:00:00Z',
              followingCount: 0,
              followersCount: 0,
              isSupporter: false,
              isFollowedByMe: null,
            })
          )
        ),
        ...createPublicListsHandlers(
          { handle: 'alice', displayName: 'Alice', avatarId: null, avatarFrame: null },
          [{ id: 'l1', name: 'Ciné coréen' }],
          { viewerSignedIn: false }
        )
      );
      renderRoutes(['/u/alice/listes']);
      expect(
        await screen.findByRole(
          'heading',
          { name: 'Les listes d’Alice', level: 1 },
          { timeout: 20000 }
        )
      ).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: /^connexion$/i })).not.toBeInTheDocument();
    });

    it('a public list /u/:handle/listes/:listId stays readable without an account', async () => {
      server.use(
        authMeGuestHandler,
        ...createPublicListsHandlers(
          { handle: 'alice', displayName: 'Alice', avatarId: null, avatarFrame: null },
          [{ id: 'l1', name: 'Ciné coréen' }],
          { viewerSignedIn: false }
        )
      );
      renderRoutes(['/u/alice/listes/l1']);
      expect(
        await screen.findByRole('heading', { name: 'Ciné coréen', level: 1 }, { timeout: 20000 })
      ).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: /^connexion$/i })).not.toBeInTheDocument();
    });

    it('AppShell: the main navigation is exposed to signed-out visitors', async () => {
      server.use(authMeGuestHandler);
      renderRoutes(['/']);
      await screen.findByRole(
        'heading',
        { name: /on regarde ce soir/i, level: 1 },
        { timeout: 20000 }
      );
      const navs = screen.getAllByRole('navigation', { name: /navigation principale/i });
      expect(navs.length).toBeGreaterThan(0);
      const mobileNav = navs.at(-1);
      if (!mobileNav) throw new Error('Mobile nav introuvable');
      const labels = within(mobileNav)
        .getAllByRole('link')
        .map((link) => link.textContent?.trim());
      expect(labels).toEqual(['Explorer', 'Soirées', 'Créer', 'Listes', 'Connexion']);
      expect(within(mobileNav).getByRole('link', { name: /^Connexion$/i })).toHaveAttribute(
        'href',
        '/login'
      );
      expect(within(mobileNav).getByRole('link', { name: /^Créer$/i })).toHaveAttribute(
        'href',
        '/new'
      );
      const desktopNav = navs.at(0);
      if (!desktopNav) throw new Error('Nav bureau introuvable');
      expect(within(desktopNav).getByRole('link', { name: /^Soirées$/i })).toHaveAttribute(
        'href',
        '/my-events'
      );
      expect(
        within(desktopNav).queryByRole('link', { name: /^Nouvelle soirée$/i })
      ).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^Nouvelle soirée$/i })).not.toBeInTheDocument();
    });

    it('AppShell: on an auth page the mobile sign-in link keeps the pending returnTo', async () => {
      server.use(authMeGuestHandler);
      renderRoutes(['/register?returnTo=%2Fe%2Fsoiree-horreur']);
      await screen.findByRole('heading', { name: /^inscription$/i, level: 1 }, { timeout: 20000 });
      const mobileNav = screen
        .getAllByRole('navigation', { name: /navigation principale/i })
        .at(-1);
      if (!mobileNav) throw new Error('Mobile nav not found');
      expect(within(mobileNav).getByRole('link', { name: /^Connexion$/i })).toHaveAttribute(
        'href',
        '/login?returnTo=%2Fe%2Fsoiree-horreur'
      );
    });

    it('AppShell: on an auth page without returnTo the mobile sign-in link leads home afterwards', async () => {
      server.use(authMeGuestHandler);
      renderRoutes(['/forgot-password']);
      await screen.findByRole('heading', { level: 1 }, { timeout: 20000 });
      const mobileNav = screen
        .getAllByRole('navigation', { name: /navigation principale/i })
        .at(-1);
      if (!mobileNav) throw new Error('Mobile nav not found');
      expect(within(mobileNav).getByRole('link', { name: /^Connexion$/i })).toHaveAttribute(
        'href',
        '/login'
      );
    });

    it('AppShell : les boutons de connexion et inscription remplacent la cloche et le menu du compte', async () => {
      server.use(authMeGuestHandler);
      renderRoutes(['/']);
      await screen.findByRole(
        'heading',
        { name: /on regarde ce soir/i, level: 1 },
        { timeout: 20000 }
      );
      const banner = screen.getByRole('banner');
      await waitFor(() => {
        expect(within(banner).getByRole('link', { name: /^se connecter$/i })).toHaveAttribute(
          'href',
          '/login'
        );
      });
      expect(within(banner).getByRole('link', { name: /^créer un compte$/i })).toHaveAttribute(
        'href',
        '/register'
      );
      expect(screen.queryByRole('button', { name: /menu du compte/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /^notifications$/i })).not.toBeInTheDocument();
    });

    it(`AppShell: no "What's new" link is exposed to signed-out visitors`, async () => {
      server.use(authMeGuestHandler);
      renderRoutes(['/']);
      await screen.findByRole(
        'heading',
        { name: /on regarde ce soir/i, level: 1 },
        { timeout: 20000 }
      );
      expect(screen.queryByRole('button', { name: /nouveautés/i })).not.toBeInTheDocument();
    });
  });

  describe('signed-in user', () => {
    it("route / sert la page d'exploration au lieu de rediriger", async () => {
      server.use(
        authedUserHandler,
        http.get(`${TEST_API_V1}/events/mine`, () =>
          apiJson<'MyEventsListResponse'>({
            events: [],
            hasMore: false,
            totalActive: 0,
            totalFinished: 0,
          })
        )
      );
      renderRoutes(['/']);
      expect(
        await screen.findByRole(
          'heading',
          { name: /on regarde ce soir/i, level: 1 },
          { timeout: 20000 }
        )
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('heading', { name: /^mes soirées$/i, level: 1 })
      ).not.toBeInTheDocument();
    });

    it('exposes Explore in the nav once signed in', async () => {
      server.use(
        authedUserHandler,
        http.get(`${TEST_API_V1}/events/mine`, () =>
          apiJson<'MyEventsListResponse'>({
            events: [],
            hasMore: false,
            totalActive: 0,
            totalFinished: 0,
          })
        )
      );
      renderRoutes(['/my-events']);
      const exploreLinks = await screen.findAllByRole('link', { name: /explorer/i });
      expect(exploreLinks.length).toBeGreaterThan(0);
      for (const link of exploreLinks) {
        expect(link).toHaveAttribute('href', '/');
      }
    });

    it('AppShell exposes My movie nights and the creation shortcut in the nav (Settings lives in the avatar menu)', async () => {
      server.use(
        authedUserHandler,
        http.get(`${TEST_API_V1}/events/mine`, () =>
          apiJson<'MyEventsListResponse'>({
            events: [],
            hasMore: false,
            totalActive: 0,
            totalFinished: 0,
          })
        )
      );
      renderRoutes(['/my-events']);
      await screen.findByRole('button', { name: /menu du compte/i }, { timeout: 20000 });
      const navs = screen.getAllByRole('navigation', { name: /navigation principale/i });
      expect(navs).toHaveLength(2);
      const mobileNav = navs.at(-1);
      if (!mobileNav) throw new Error('Mobile nav introuvable');
      expect(within(mobileNav).queryByRole('link', { name: /^Accueil$/i })).not.toBeInTheDocument();
      expect(within(mobileNav).getByRole('link', { name: /^Soirées$/i })).toHaveAttribute(
        'href',
        '/my-events'
      );
      expect(
        within(mobileNav).queryByRole('link', { name: /^Mes soirées$/i })
      ).not.toBeInTheDocument();
      expect(within(mobileNav).getByRole('button', { name: /^Créer$/i })).toBeInTheDocument();
      expect(within(mobileNav).queryByRole('link', { name: /^Créer$/i })).not.toBeInTheDocument();
      const desktopNav = navs.at(0);
      if (!desktopNav) throw new Error('Nav bureau introuvable');
      expect(
        within(desktopNav).queryByRole('link', { name: /^Nouvelle soirée$/i })
      ).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^Nouvelle soirée$/i })).toBeInTheDocument();
      expect(within(desktopNav).getByRole('link', { name: /^Mes soirées$/i })).toHaveAttribute(
        'href',
        '/my-events'
      );
      expect(
        within(mobileNav).queryByRole('link', { name: /^Paramètres$/i })
      ).not.toBeInTheDocument();
      const labels = within(mobileNav)
        .getAllByRole('link')
        .map((link) => link.textContent?.trim());
      expect(labels).toEqual(['Explorer', 'Soirées', 'Listes', 'Profil']);
      expect(within(mobileNav).getByRole('link', { name: /^Profil$/i })).toHaveAttribute(
        'href',
        '/u/alice'
      );
    });

    it('AppShell opens the creation window over the current page from the header button', async () => {
      const user = userEvent.setup();
      server.use(
        authedUserHandler,
        http.get(`${TEST_API_V1}/events/mine`, () =>
          apiJson<'MyEventsListResponse'>({
            events: [],
            hasMore: false,
            totalActive: 0,
            totalFinished: 0,
          })
        )
      );
      renderRoutes(['/my-events']);
      await user.click(
        await screen.findByRole('button', { name: /^Nouvelle soirée$/i }, { timeout: 20000 })
      );

      const dialog = await screen.findByRole('dialog', { name: 'Nouvelle soirée' });
      expect(within(dialog).getByRole('button', { name: 'Créer la soirée' })).toBeInTheDocument();
    });

    it('AppShell points the mobile Profil tab to the settings while my profile is private', async () => {
      server.use(
        http.get(`${TEST_API_V1}/auth/me`, () =>
          apiJson<'UserProfileResponse'>(
            buildUserProfile({
              userId: 'u1',
              displayName: 'Alice',
              emailMasked: 'a***@test.local',
              uiTheme: 'system',
              accentColor: 'default',
              handle: 'alice',
              isProfilePublic: false,
            })
          )
        ),
        http.get(`${TEST_API_V1}/events/mine`, () =>
          apiJson<'MyEventsListResponse'>({
            events: [],
            hasMore: false,
            totalActive: 0,
            totalFinished: 0,
          })
        )
      );
      renderRoutes(['/my-events']);
      await screen.findByRole('button', { name: /menu du compte/i }, { timeout: 20000 });
      const mobileNav = screen
        .getAllByRole('navigation', { name: /navigation principale/i })
        .at(-1);
      if (!mobileNav) throw new Error('Mobile nav introuvable');
      expect(within(mobileNav).getByRole('link', { name: /^Profil$/i })).toHaveAttribute(
        'href',
        '/settings'
      );
    });

    it('AppShell never interrupts a signed-in user with a release dialog or badge', async () => {
      vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-11-07T12:00:00.000Z'));
      server.use(
        http.get(`${TEST_API_V1}/auth/me`, () =>
          apiJson<'UserProfileResponse'>(
            buildUserProfile({
              userId: 'u1',
              displayName: 'Alice',
              emailMasked: 'a***@test.local',
              uiTheme: 'system',
              accentColor: 'default',
              createdAt: '2026-06-01T00:00:00.000Z',
            })
          )
        ),
        http.get(`${TEST_API_V1}/events/mine`, () =>
          apiJson<'MyEventsListResponse'>({
            events: [],
            hasMore: false,
            totalActive: 0,
            totalFinished: 0,
          })
        )
      );
      renderRoutes(['/my-events']);
      await screen.findByRole('button', { name: /menu du compte/i }, { timeout: 20000 });
      expect(screen.queryByRole('button', { name: /nouveautés/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('dialog', { name: /quoi de neuf/i })).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Journal des versions' })).toHaveAttribute(
        'href',
        '/nouveautes'
      );
    });

    it('route /nouveautes shows the release notes', async () => {
      renderRoutes(['/nouveautes']);
      expect(
        await screen.findByRole(
          'heading',
          { name: 'Journal des versions', level: 1 },
          { timeout: 20000 }
        )
      ).toBeInTheDocument();
    });
  });

  it('the brand always leads to the site root', async () => {
    server.use(authMeGuestHandler);
    renderRoutes(['/']);
    await screen.findByRole(
      'heading',
      { name: /on regarde ce soir/i, level: 1 },
      { timeout: 20000 }
    );
    await waitFor(() => {
      expect(screen.getByRole('link', { name: /movie picker, accueil/i })).toHaveAttribute(
        'href',
        '/'
      );
    });
  });
});
