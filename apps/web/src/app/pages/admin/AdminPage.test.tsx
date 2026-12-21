import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { http } from 'msw';
import AdminPage from '@/app/pages/admin/AdminPage';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { buildUserProfile } from '@/test-utils/userProfile';
import {
  buildAdminAccount,
  buildAdminAccountsPage,
  buildAdminAuditEntry,
  buildAdminAuditPage,
  buildAdminUsage,
} from '@/test-utils/admin';
import {
  fakeAssertion,
  installFakeWebAuthn,
  PASSKEY_REQUEST_OPTIONS,
} from '@/test-utils/fakeWebAuthn';
import { apiErrorJson, apiJson } from '@/mocks/apiJson';
import { TEST_API_V1 } from '@/mocks/handlers';
import { server } from '@/mocks/server';
import { clearSessionHint, setSessionHint } from '@/features/auth/session-hint';
import type { ApiSchemas } from '@/shared/api/contract';

const ADMIN = `${TEST_API_V1}/admin`;

type Calls = { session: number; usage: number; accounts: URL[]; audit: URL[] };

let calls: Calls;

function signedIn(isAdmin = true) {
  return http.get(`${TEST_API_V1}/auth/me`, () =>
    apiJson<'UserProfileResponse'>(buildUserProfile({ isAdmin }))
  );
}

function passkeySession(writableUntil: string | null = null) {
  return http.get(`${ADMIN}/session`, () => {
    calls.session++;
    return apiJson<'AdminSessionResponse'>({ authMethod: 'passkey', writableUntil });
  });
}

function usage(payload: ApiSchemas['AdminUsageResponse'] = buildAdminUsage()) {
  return http.get(`${ADMIN}/usage`, () => {
    calls.usage++;
    return apiJson<'AdminUsageResponse'>(payload);
  });
}

function accounts(
  answer: (url: URL) => ApiSchemas['AdminAccountsPageResponse'] = () =>
    buildAdminAccountsPage([buildAdminAccount()])
) {
  return http.get(`${ADMIN}/accounts`, ({ request }) => {
    const url = new URL(request.url);
    calls.accounts.push(url);
    return apiJson<'AdminAccountsPageResponse'>(answer(url));
  });
}

function audit(
  answer: (url: URL) => ApiSchemas['AdminAuditPageResponse'] = () => buildAdminAuditPage([])
) {
  return http.get(`${ADMIN}/audit`, ({ request }) => {
    const url = new URL(request.url);
    calls.audit.push(url);
    return apiJson<'AdminAuditPageResponse'>(answer(url));
  });
}

function openConsole(...overrides: Parameters<typeof server.use>) {
  server.use(...overrides, signedIn(), passkeySession(), usage(), accounts(), audit());
}

function renderAdmin() {
  return render(
    <AppTestProviders>
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route path="/admin" element={<AdminPage />} />
        </Routes>
      </MemoryRouter>
    </AppTestProviders>
  );
}

function section(name: string) {
  const heading = screen.getByRole('heading', { name: new RegExp(`^${name}`) });
  const region = heading.closest('section');
  if (!region) throw new Error(`section ${name} not found`);
  return region;
}

describe('AdminPage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 21, 12, 0));
    localStorage.setItem('moviepicker-locale', 'fr');
    setSessionHint();
    calls = { session: 0, usage: 0, accounts: [], audit: [] };
  });

  afterEach(() => {
    vi.useRealTimers();
    clearSessionHint();
    localStorage.clear();
  });

  describe('access', () => {
    it('answers a member who is not an administrator with the page not found, without asking the console', async () => {
      server.use(signedIn(false), passkeySession());

      renderAdmin();

      expect(await screen.findByRole('heading', { name: 'Page introuvable' })).toBeInTheDocument();
      expect(calls.session).toBe(0);
    });

    it('answers with the page not found when the console says it does not exist', async () => {
      server.use(
        signedIn(),
        http.get(`${ADMIN}/session`, () => apiErrorJson(404, 'not_found'))
      );

      renderAdmin();

      expect(await screen.findByRole('heading', { name: 'Page introuvable' })).toBeInTheDocument();
    });

    it('asks for a passkey when the session was opened otherwise, and reads nothing else', async () => {
      server.use(
        signedIn(),
        http.get(`${ADMIN}/session`, () => apiErrorJson(403, 'admin_passkey_required')),
        usage(),
        accounts(),
        audit()
      );

      renderAdmin();

      expect(
        await screen.findByRole('heading', { name: 'Reconnectez-vous avec une passkey' })
      ).toBeInTheDocument();
      expect(
        screen.getByText(
          'Cette session n’a pas été ouverte par passkey. La console n’accepte que les sessions ouvertes par passkey.'
        )
      ).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 1, name: 'Administration' })).toBeInTheDocument();
      expect(calls.usage).toBe(0);
      expect(calls.accounts).toHaveLength(0);
      expect(calls.audit).toHaveLength(0);
    });

    it('opens the console once the administrator signs in again with a passkey', async () => {
      const webAuthn = installFakeWebAuthn();
      webAuthn.get.mockResolvedValue(fakeAssertion());
      let passkeyUsed = false;
      let sentReturnTo: unknown;
      server.use(
        signedIn(),
        http.get(`${ADMIN}/session`, () =>
          passkeyUsed
            ? apiJson<'AdminSessionResponse'>({ authMethod: 'passkey', writableUntil: null })
            : apiErrorJson(403, 'admin_passkey_required')
        ),
        http.post(`${TEST_API_V1}/auth/passkeys/sign-in/options`, () =>
          apiJson<'PasskeyOptionsResponse'>({ options: PASSKEY_REQUEST_OPTIONS, token: 'tok' })
        ),
        http.post(`${TEST_API_V1}/auth/passkeys/sign-in`, async ({ request }) => {
          sentReturnTo = ((await request.json()) as { returnTo?: string }).returnTo;
          passkeyUsed = true;
          return apiJson<'PasskeySignInResponse'>({
            userId: 'u1',
            displayName: 'Léa',
            passkeyId: 'pk1',
          });
        }),
        usage(),
        accounts(),
        audit()
      );
      const user = userEvent.setup();

      renderAdmin();
      await user.click(await screen.findByRole('button', { name: 'Me reconnecter par passkey' }));

      expect(await screen.findByText('Session ouverte par passkey')).toBeInTheDocument();
      expect(sentReturnTo).toBe('/admin');
      await waitFor(() => expect(calls.usage).toBe(1));
      webAuthn.restore();
    });
  });

  describe('session line', () => {
    it('says until when the passkey session allows actions, in the local time', async () => {
      openConsole(passkeySession(new Date(2026, 11, 21, 19, 42).toISOString()));

      renderAdmin();

      expect(
        await screen.findByText('Session ouverte par passkey, actions possibles jusqu’à 19 h 42')
      ).toBeInTheDocument();
    });

    it('only names the passkey when no action window is open', async () => {
      openConsole();

      renderAdmin();

      expect(await screen.findByText('Session ouverte par passkey')).toBeInTheDocument();
    });
  });

  describe('usage', () => {
    it('shows the four figures of the period and the funnel of a night link', async () => {
      openConsole();

      renderAdmin();

      await screen.findByText('4 créés sur la période');
      const usageSection = section('30 derniers jours');
      expect(within(usageSection).getByRole('link', { name: 'État du service' })).toHaveAttribute(
        'href',
        '/statut'
      );
      const figures = within(usageSection).getByRole('list', { name: 'Chiffres de la période' });
      expect(
        within(figures)
          .getAllByRole('listitem')
          .map((item) => item.textContent)
      ).toEqual([
        '52Comptes4 créés sur la période',
        '6Soirées créées5 terminées',
        '21Arrivées en soirée13 personnes',
        '38Notes données11 personnes',
      ]);
      const funnel = within(usageSection).getByRole('list', {
        name: 'Lien de soirée ouvert par un visiteur',
      });
      expect(
        within(funnel)
          .getAllByRole('listitem')
          .map((item) => item.textContent)
      ).toEqual([
        'Lien ouvert34',
        'Soirée encore ouverte29',
        'Inscription choisie9',
        'Compte créé6',
        'A rejoint la soirée5',
      ]);
    });

    it('says no anonymous count exists yet instead of an empty funnel', async () => {
      openConsole(
        usage(
          buildAdminUsage({
            hasCounts: false,
            funnel: buildAdminUsage().funnel.map((step) => ({ ...step, value: 0 })),
          })
        )
      );

      renderAdmin();

      expect(
        await screen.findByText('Aucun comptage anonyme n’existe encore sur la période.')
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('list', { name: 'Lien de soirée ouvert par un visiteur' })
      ).not.toBeInTheDocument();
    });

    it('keeps the rest of the console when the figures fail, with a retry', async () => {
      openConsole(http.get(`${ADMIN}/usage`, () => apiErrorJson(500, 'internal_error')));

      renderAdmin();

      expect(
        await screen.findByText('Les chiffres n’ont pas pu être chargés.')
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Réessayer/ })).toBeInTheDocument();
      expect(await screen.findByText('@lea_m')).toBeInTheDocument();
    });
  });

  describe('accounts', () => {
    it('lists each account with its masked address, sign-in methods and dates', async () => {
      openConsole(
        accounts(() =>
          buildAdminAccountsPage(
            [
              buildAdminAccount({ lastSeenAt: new Date(2026, 11, 21, 8, 0).toISOString() }),
              buildAdminAccount({
                id: 'acc-nico',
                handle: 'nico_k',
                displayName: 'Nico K.',
                maskedEmail: 'n***@proton.me',
                emailVerified: false,
                signInMethods: ['password', 'github'],
                createdAt: '2026-12-18T12:00:00Z',
                lastSeenAt: null,
              }),
              buildAdminAccount({
                id: 'acc-camille',
                handle: null,
                displayName: 'Camille',
                maskedEmail: null,
                emailVerified: false,
                signInMethods: [],
                isGuest: true,
                createdAt: '2026-12-19T12:00:00Z',
                guestExpiresAt: '2027-03-19T12:00:00Z',
                guestEventTitle: 'Soirée horreur',
              }),
            ],
            { total: 52 }
          )
        )
      );

      renderAdmin();

      const lea = (await screen.findByText('@lea_m')).closest('li');
      if (!lea) throw new Error('row not found');
      expect(within(lea).getByRole('link')).toHaveAttribute('href', '/u/lea_m');
      expect(lea).toHaveTextContent('Léa Moreau, l***@gmail.com');
      expect(lea).toHaveTextContent('Passkey');
      expect(lea).toHaveTextContent('Créé le 1 déc.');
      expect(lea).toHaveTextContent('Vu aujourd’hui');

      const nico = screen.getByText('@nico_k').closest('li');
      if (!nico) throw new Error('row not found');
      expect(within(nico).getByText('Adresse non confirmée')).toBeInTheDocument();
      expect(nico).toHaveTextContent('Mot de passe, GitHub');
      expect(nico).toHaveTextContent('Jamais vu');

      const camille = screen.getByText('Camille').closest('li');
      if (!camille) throw new Error('row not found');
      expect(within(camille).queryByRole('link')).not.toBeInTheDocument();
      expect(within(camille).getByText('Invité')).toBeInTheDocument();
      expect(camille).toHaveTextContent('Invitation à « Soirée horreur », sans adresse');
      expect(camille).toHaveTextContent('Lien de soirée');
      expect(camille).toHaveTextContent('Effacé le 19 mars 2027 sans visite');

      expect(screen.getByText('3 sur 52')).toBeInTheDocument();
    });

    it('asks the server again for each kind, age and order chosen', async () => {
      openConsole();
      const user = userEvent.setup();

      renderAdmin();
      await screen.findByText('@lea_m');
      expect(calls.accounts[0]?.searchParams.toString()).toBe(
        'kind=all&createdWithin=all&sort=newest&limit=20'
      );
      const tabs = section('Comptes');
      expect(within(tabs).getByRole('button', { name: 'Tous 52' })).toHaveAttribute(
        'aria-pressed',
        'true'
      );

      await user.click(within(tabs).getByRole('button', { name: 'Membres 44' }));
      await waitFor(() => expect(calls.accounts.at(-1)?.searchParams.get('kind')).toBe('members'));
      expect(within(tabs).getByRole('button', { name: 'Membres 44' })).toHaveAttribute(
        'aria-pressed',
        'true'
      );

      await user.click(within(tabs).getByRole('button', { name: /^Date de création/ }));
      await user.click(screen.getByRole('option', { name: 'Créés\u00a0: 7 jours' }));
      await waitFor(() =>
        expect(calls.accounts.at(-1)?.searchParams.get('createdWithin')).toBe('7d')
      );

      await user.click(within(tabs).getByRole('button', { name: /^Ordre de la liste/ }));
      await user.click(screen.getByRole('option', { name: 'Dernière visite d’abord' }));
      await waitFor(() =>
        expect(calls.accounts.at(-1)?.searchParams.toString()).toBe(
          'kind=members&createdWithin=7d&sort=last_seen&limit=20'
        )
      );
    });

    it('waits for the typing to settle before searching', async () => {
      openConsole();
      const user = userEvent.setup();

      renderAdmin();
      await screen.findByText('@lea_m');
      await user.type(screen.getByRole('searchbox', { name: 'Chercher un compte' }), 'lea');

      await waitFor(() => expect(calls.accounts.at(-1)?.searchParams.get('q')).toBe('lea'));
      expect(calls.accounts.map((url) => url.searchParams.get('q'))).toEqual([null, 'lea']);
    });

    it('says the account was found by its exact address, which stays masked', async () => {
      openConsole(
        accounts((url) =>
          url.searchParams.get('q')
            ? buildAdminAccountsPage([buildAdminAccount({ handle: 'a_dupont' })], { total: 1 })
            : buildAdminAccountsPage([buildAdminAccount()])
        )
      );
      const user = userEvent.setup();

      renderAdmin();
      await screen.findByText('@lea_m');
      await user.type(
        screen.getByRole('searchbox', { name: 'Chercher un compte' }),
        'alex.dupont@gmail.com'
      );

      expect(await screen.findByText('@a_dupont')).toBeInTheDocument();
      expect(
        screen.getByText('1 compte trouvé par l’adresse exacte. L’adresse reste masquée.')
      ).toBeInTheDocument();
      expect(screen.queryByText(/sur 1$/)).not.toBeInTheDocument();
    });

    it.each([
      ['lea', 'Aucun compte ne correspond'],
      ['nobody@example.com', 'Aucun compte avec cette adresse'],
    ])('says nothing matches %s', async (query, message) => {
      openConsole(
        accounts((url) =>
          url.searchParams.get('q')
            ? buildAdminAccountsPage([], { total: 0 })
            : buildAdminAccountsPage([buildAdminAccount()])
        )
      );
      const user = userEvent.setup();

      renderAdmin();
      await screen.findByText('@lea_m');
      await user.type(screen.getByRole('searchbox', { name: 'Chercher un compte' }), query);

      expect(await screen.findByText(message)).toBeInTheDocument();
    });

    it('loads the next page from the cursor', async () => {
      openConsole(
        accounts((url) =>
          url.searchParams.get('cursor') === 'next'
            ? buildAdminAccountsPage([buildAdminAccount({ id: 'acc-tom', handle: 'tom_r' })], {
                total: 2,
              })
            : buildAdminAccountsPage([buildAdminAccount()], { total: 2, nextCursor: 'next' })
        )
      );
      const user = userEvent.setup();

      renderAdmin();
      expect(await screen.findByText('1 sur 2')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Afficher 1 de plus' }));

      expect(await screen.findByText('@tom_r')).toBeInTheDocument();
      expect(screen.getByText('2 sur 2')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /de plus$/ })).not.toBeInTheDocument();
    });
  });

  describe('journal', () => {
    it('shows an intact chain and each entry with its date, detail and trace', async () => {
      openConsole(
        audit(() =>
          buildAdminAuditPage([
            buildAdminAuditEntry({
              seq: 2,
              at: new Date(2026, 11, 15, 9, 11).toISOString(),
              reason: 'email',
              traceId: 'a3ce929d0e0e4736',
            }),
            buildAdminAuditEntry({ seq: 1, reason: 'google' }),
          ])
        )
      );

      renderAdmin();

      await screen.findByText('Intact');
      const journal = section('Journal');
      const entries = within(journal).getAllByRole('listitem');
      expect(entries).toHaveLength(2);
      expect(entries[0]).toHaveTextContent('15 déc., 9 h 11');
      expect(entries[0]).toHaveTextContent('Accès refusé à la console');
      expect(entries[0]).toHaveTextContent('Session ouverte par mot de passe');
      expect(entries[0]).toHaveTextContent('trace a3ce929d0e0e4736');
      expect(entries[1]).toHaveTextContent('Session ouverte par Google');
      expect(entries[1]).not.toHaveTextContent('trace');
    });

    it('says where the chain is broken', async () => {
      openConsole(
        audit(() =>
          buildAdminAuditPage([buildAdminAuditEntry({ seq: 3 })], {
            chain: 'broken',
            brokenAtSeq: 3,
          })
        )
      );

      renderAdmin();

      expect(await screen.findByText('Chaîne rompue à l’entrée 3')).toBeInTheDocument();
      expect(screen.queryByText('Intact')).not.toBeInTheDocument();
    });

    it('says the journal is empty', async () => {
      openConsole();

      renderAdmin();

      expect(await screen.findByText('Aucune entrée')).toBeInTheDocument();
    });

    it('reads older entries before the last one shown', async () => {
      openConsole(
        audit((url) =>
          url.searchParams.get('before') === '5'
            ? buildAdminAuditPage([buildAdminAuditEntry({ seq: 4, reason: 'github' })])
            : buildAdminAuditPage([buildAdminAuditEntry({ seq: 5 })], { nextBefore: 5 })
        )
      );
      const user = userEvent.setup();

      renderAdmin();
      await user.click(await screen.findByRole('button', { name: 'Afficher plus' }));

      expect(await screen.findByText('Session ouverte par GitHub')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Afficher plus' })).not.toBeInTheDocument();
    });
  });
});
