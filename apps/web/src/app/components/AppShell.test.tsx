import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { http } from 'msw';
import { apiErrorJson, apiJson } from '@/mocks/apiJson';
import { buildUserProfile } from '@/test-utils/userProfile';
import AppShell from '@/app/components/AppShell';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { authMeGuestHandler, TEST_API_V1 } from '@/mocks/handlers';
import { IN_APP_BANNER_DISMISSED_KEY } from '@/app/components/InAppBrowserBanner';
import { loadLocale } from '@/shared/i18n';
import { fr } from '@/shared/i18n/locales/fr';
import { en } from '@/shared/i18n/locales/en';
import { PopcornTapContext } from '@/shared/contexts/PopcornTapContext';
import { server } from '@/mocks/server';
import { stubMatchMedia } from '@/test-utils/matchMedia';
import {
  removeVibrate,
  restoreElementAnimate,
  stubElementAnimate,
  stubVibrate,
} from '@/test-utils/motion';

const SNAPCHAT_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Snapchat/12.71.0.34';
const IN_APP_TITLE = fr.inAppBrowser.banner.title;
const ENGLISH_TITLE = en.languageSuggestion.title;

const { loadDialog } = vi.hoisted(() => ({ loadDialog: vi.fn(() => Promise.resolve()) }));

vi.mock(
  '@/features/events/components/create-event/createEventDialogContext',
  async (importOriginal) => ({
    ...(await importOriginal<
      typeof import('@/features/events/components/create-event/createEventDialogContext')
    >()),
    loadCreateEventDialog: loadDialog,
  })
);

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

function renderShell(path = '/') {
  return render(
    <AppTestProviders>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="*" element={<p>Page</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </AppTestProviders>
  );
}

function CurrentPath() {
  return <p>{useLocation().pathname}</p>;
}

function renderShellWithTap(tap: () => boolean) {
  return render(
    <AppTestProviders>
      <PopcornTapContext.Provider value={tap}>
        <MemoryRouter initialEntries={['/films']}>
          <Routes>
            <Route element={<AppShell />}>
              <Route path="*" element={<CurrentPath />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </PopcornTapContext.Provider>
    </AppTestProviders>
  );
}

describe('AppShell', () => {
  afterEach(() => {
    loadDialog.mockClear();
    vi.unstubAllGlobals();
  });

  function runIdleCallbacksAtOnce() {
    vi.stubGlobal('requestIdleCallback', (callback: () => void) => {
      callback();
      return 1;
    });
    vi.stubGlobal('cancelIdleCallback', () => undefined);
  }

  it('stays on the page when a click on the logo starts the hidden game', async () => {
    const tap = vi.fn().mockReturnValueOnce(true).mockReturnValue(false);
    renderShellWithTap(tap);
    const brand = await screen.findByRole('link', { name: fr.nav.brandLabel });
    fireEvent.click(brand);
    expect(tap).toHaveBeenCalledTimes(1);
    expect(screen.getByText('/films')).toBeInTheDocument();
    fireEvent.click(brand);
    expect(await screen.findByText('/')).toBeInTheDocument();
  });

  it('fetches the creation window while idle once the visitor is signed in', async () => {
    runIdleCallbacksAtOnce();
    server.use(authedUserHandler);
    renderShell();

    await screen.findByRole('button', { name: /menu du compte/i }, { timeout: 20000 });

    expect(loadDialog).toHaveBeenCalled();
  });

  it('leaves the creation window unfetched for a visitor', async () => {
    runIdleCallbacksAtOnce();
    server.use(authMeGuestHandler);
    renderShell();

    await screen.findAllByRole('link', { name: /^se connecter$/i }, { timeout: 20000 });

    expect(loadDialog).not.toHaveBeenCalled();
  });

  it.each(['/listes', '/listes/l1', '/watchlist'])(
    'leads to the lists and keeps them active on %s',
    async (path) => {
      server.use(authedUserHandler);
      renderShell(path);

      await screen.findByRole('button', { name: /menu du compte/i }, { timeout: 20000 });
      const [desktopNav, mobileNav] = screen.getAllByRole('navigation', {
        name: 'Navigation principale',
      });
      const desktopLink = within(desktopNav!).getByRole('link', { name: 'Mes listes' });
      const mobileLink = within(mobileNav!).getByRole('link', { name: 'Listes' });
      for (const link of [desktopLink, mobileLink]) {
        expect(link).toHaveAttribute('href', '/listes');
        expect(link).toHaveAttribute('aria-current', 'page');
      }
    }
  );

  it('signed in: Mes groupes in the top bar, Groupes in place of Profil on the phone bar', async () => {
    server.use(authedUserHandler);
    renderShell('/groupes');

    await screen.findByRole('button', { name: /menu du compte/i }, { timeout: 20000 });
    const [desktopNav, mobileNav] = screen.getAllByRole('navigation', {
      name: 'Navigation principale',
    });
    const desktopLink = within(desktopNav!).getByRole('link', { name: 'Mes groupes' });
    const mobileLink = within(mobileNav!).getByRole('link', { name: 'Groupes' });
    for (const link of [desktopLink, mobileLink]) {
      expect(link).toHaveAttribute('href', '/groupes');
      expect(link).toHaveAttribute('aria-current', 'page');
    }
    expect(within(mobileNav!).queryByRole('link', { name: 'Profil' })).not.toBeInTheDocument();
  });

  it('shortens the creation button where the top bar is narrow', async () => {
    stubMatchMedia((query) => query === '(max-width: 63.9375rem)');
    server.use(authedUserHandler);
    renderShell('/groupes');

    const header = await screen.findByRole('banner');
    expect(await within(header).findByRole('button', { name: 'Créer' })).toBeInTheDocument();
    expect(within(header).queryByRole('button', { name: 'Nouvelle soirée' })).toBeNull();
  });

  it('counts the pending group invitations on the groups tab', async () => {
    server.use(
      authedUserHandler,
      http.get(`${TEST_API_V1}/groups`, () =>
        apiJson<'MyGroupsResponse'>({
          groups: [],
          invitations: [
            {
              groupId: 'g1',
              name: 'Ciné du jeudi',
              invitedByDisplayName: 'Léa',
              memberCount: 3,
              memberPreview: [],
              invitedAt: '2026-12-01T10:00:00Z',
            },
          ],
          nextNights: [],
          showcases: [],
        })
      )
    );
    renderShell('/');

    await screen.findByRole('button', { name: /menu du compte/i }, { timeout: 20000 });
    const [desktopNav, mobileNav] = screen.getAllByRole('navigation', {
      name: 'Navigation principale',
    });
    expect(
      await within(desktopNav!).findByRole('link', { name: 'Mes groupes, 1 invitation en attente' })
    ).toBeInTheDocument();
    expect(
      within(mobileNav!).getByRole('link', { name: 'Groupes, 1 invitation en attente' })
    ).toBeInTheDocument();
  });

  it('speaks to a visitor without calling the pages his own', async () => {
    server.use(authMeGuestHandler);
    renderShell('/films/tendances');

    await screen.findAllByRole('link', { name: /^se connecter$/i }, { timeout: 20000 });
    const [desktopNav, mobileNav] = screen.getAllByRole('navigation', {
      name: 'Navigation principale',
    });
    for (const nav of [desktopNav!, mobileNav!]) {
      expect(within(nav).getByRole('link', { name: 'Soirées' })).toHaveAttribute(
        'href',
        '/my-events'
      );
      expect(within(nav).getByRole('link', { name: 'Listes' })).toHaveAttribute('href', '/listes');
      expect(within(nav).queryByRole('link', { name: /^mes /i })).not.toBeInTheDocument();
    }
    expect(within(desktopNav!).getByRole('link', { name: 'Explorer' })).toHaveAttribute(
      'href',
      '/'
    );
    expect(
      within(desktopNav!).queryByRole('link', { name: 'Comment ça marche' })
    ).not.toBeInTheDocument();
  });

  it('opens the search and actions window with Cmd+K and from the loupe', async () => {
    server.use(authMeGuestHandler);
    renderShell('/films/tendances');
    const loupe = await screen.findByRole('button', { name: 'Rechercher' }, { timeout: 20000 });

    fireEvent.keyDown(document.body, { key: 'k', metaKey: true });
    expect(await screen.findByRole('dialog', { name: 'Rechercher ou agir' })).toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: 'k', metaKey: true });
    expect(screen.queryByRole('dialog', { name: 'Rechercher ou agir' })).not.toBeInTheDocument();

    await userEvent.click(loupe);
    expect(await screen.findByRole('dialog', { name: 'Rechercher ou agir' })).toBeInTheDocument();
  });

  it('signs in the local dev account in one click from the header, in development', async () => {
    let body: unknown = null;
    let signedIn = false;
    server.use(
      http.get(`${TEST_API_V1}/auth/me`, () =>
        signedIn
          ? apiJson<'UserProfileResponse'>(
              buildUserProfile({
                userId: 'u-dev',
                displayName: 'Dev',
                emailMasked: 'd***@test.local',
                uiTheme: 'system',
                accentColor: 'default',
                handle: 'dev',
                isProfilePublic: true,
              })
            )
          : apiErrorJson(401, 'unauthorized')
      ),
      http.post(`${TEST_API_V1}/auth/login`, async ({ request }) => {
        body = await request.json();
        signedIn = true;
        return apiJson<'LoginResponse'>({
          userId: 'u1',
          displayName: 'Alice',
          twoFactorRequired: false,
        });
      })
    );
    const user = userEvent.setup();
    renderShell('/films/tendances');

    await user.click(
      await screen.findByRole(
        'button',
        { name: 'Connexion rapide compte développeur (local uniquement)' },
        { timeout: 20000 }
      )
    );

    expect(await screen.findByRole('button', { name: /menu du compte/i })).toBeInTheDocument();
    expect(body).toMatchObject({ email: 'dev@test.local' });
  });

  it('leaves only the brand around the onboarding of a new account', async () => {
    server.use(authedUserHandler);
    renderShell('/bienvenue');

    expect(await screen.findByText('Page')).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByRole('navigation', { name: 'Navigation principale' })
      ).not.toBeInTheDocument()
    );
    expect(screen.queryByRole('button', { name: /menu du compte/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('contentinfo')).not.toBeInTheDocument();
  });

  it('opens the same creation page from the mobile bar as from the home page', async () => {
    server.use(authMeGuestHandler);
    renderShell('/films/tendances');

    await screen.findAllByRole('link', { name: /^se connecter$/i }, { timeout: 20000 });
    const [, mobileNav] = screen.getAllByRole('navigation', { name: 'Navigation principale' });
    expect(within(mobileNav!).getByRole('link', { name: 'Créer' })).toHaveAttribute('href', '/new');
  });

  it('bounces the icon of the tab I open from the mobile bar and taps the phone', async () => {
    server.use(authMeGuestHandler);
    const animate = stubElementAnimate();
    stubMatchMedia(false);
    const vibrate = stubVibrate();
    renderShell('/films/tendances');

    await screen.findAllByRole('link', { name: /^se connecter$/i }, { timeout: 20000 });
    const [, mobileNav] = screen.getAllByRole('navigation', { name: 'Navigation principale' });
    const other = within(mobileNav!)
      .getAllByRole('link')
      .find((link) => !link.hasAttribute('aria-current') && link.getAttribute('href') !== '/new')!;

    fireEvent.click(other);
    expect(vibrate).toHaveBeenCalledWith(8);
    expect(animate.mock.contexts).toContain(other.querySelector('svg'));

    await waitFor(() => expect(other).toHaveAttribute('aria-current', 'page'));
    fireEvent.click(other);
    expect(vibrate).toHaveBeenCalledTimes(1);
    restoreElementAnimate();
    removeVibrate();
  });

  it('slides the header away while the page scrolls down on a phone', async () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        matches: true,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }))
    );
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      callback(0);
      return 1;
    });
    Object.defineProperty(document.documentElement, 'scrollHeight', {
      configurable: true,
      value: 5000,
    });
    try {
      server.use(authMeGuestHandler);
      renderShell('/films/tendances');
      const header = screen.getByRole('banner');
      const shell = header.parentElement!;
      expect(shell).not.toHaveAttribute('data-header-hidden');

      for (const y of [200, 400]) {
        Object.defineProperty(window, 'scrollY', { configurable: true, writable: true, value: y });
        fireEvent.scroll(window);
      }

      await waitFor(() => expect(shell).toHaveAttribute('data-header-hidden'));
    } finally {
      vi.unstubAllGlobals();
      Object.defineProperty(window, 'scrollY', { configurable: true, writable: true, value: 0 });
    }
  });

  it('keeps the English suggestion waiting behind the in-app browser notice', async () => {
    const userAgent = Object.getOwnPropertyDescriptor(navigator, 'userAgent');
    Object.defineProperty(navigator, 'userAgent', { configurable: true, value: SNAPCHAT_UA });
    localStorage.removeItem('moviepicker-locale');
    localStorage.removeItem(IN_APP_BANNER_DISMISSED_KEY);
    try {
      server.use(authMeGuestHandler);
      const user = userEvent.setup();
      renderShell('/films/tendances');

      const inAppNotice = await screen.findByRole('region', { name: IN_APP_TITLE });
      await act(() => loadLocale('en'));
      expect(screen.queryByRole('region', { name: ENGLISH_TITLE })).not.toBeInTheDocument();

      await user.click(within(inAppNotice).getByRole('button', { name: 'Fermer' }));

      expect(await screen.findByRole('region', { name: ENGLISH_TITLE })).toBeInTheDocument();
      expect(screen.queryByRole('region', { name: IN_APP_TITLE })).not.toBeInTheDocument();
    } finally {
      if (userAgent) Object.defineProperty(navigator, 'userAgent', userAgent);
      localStorage.removeItem(IN_APP_BANNER_DISMISSED_KEY);
    }
  });
});
