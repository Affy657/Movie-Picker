import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import accountSearchSource from '../../../../../api-dotnet/MoviePicker.Api.Domain/Admin/AdminAccountSearch.cs?raw';
import { ADMIN_ACCOUNT_SEARCH_MAX_LENGTH } from '@/app/pages/admin/adminApi';
import progressStyles from '@/shared/components/ProgressBar.module.css';
import {
  buildAdminAccount,
  buildAdminAccountsPage,
  buildAdminAuditEntry,
  buildAdminAuditPage,
  buildAdminUsage,
} from '@/test-utils/admin';
import {
  ADMIN,
  accounts,
  adminCalls as calls,
  audit,
  failedNotifications,
  passkeySession,
  renderAdmin,
  reports,
  resetAdminCalls,
  section,
  signedIn,
  usage as usageAnswer,
} from '@/test-utils/adminConsole';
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

type AdminAuditAction = ApiSchemas['AdminAuditEntryResponse']['action'];

function usage(payload: ApiSchemas['AdminUsageResponse'] = buildAdminUsage()) {
  return usageAnswer(payload);
}

function openConsole(...overrides: Parameters<typeof server.use>) {
  server.use(
    ...overrides,
    signedIn(),
    passkeySession(),
    usage(),
    reports(),
    failedNotifications(),
    accounts(),
    audit()
  );
}

describe('AdminPage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 21, 12, 0));
    localStorage.setItem('moviepicker-locale', 'fr');
    setSessionHint();
    resetAdminCalls();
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

    it.each([
      ['email', 'Cette session a été ouverte par mot de passe.'],
      ['google', 'Cette session a été ouverte par Google.'],
      ['github', 'Cette session a été ouverte par GitHub.'],
      ['unknown', 'Cette session n’a pas été ouverte par passkey.'],
    ])('says how a session opened by %s was opened', async (method, opened) => {
      server.use(
        signedIn(),
        http.get(`${ADMIN}/session`, () => apiErrorJson(403, 'admin_passkey_required', { method }))
      );

      renderAdmin();

      expect(
        await screen.findByText(
          `${opened} La console n’accepte que les sessions ouvertes par passkey.`
        )
      ).toBeInTheDocument();
    });

    it('asks for a passkey when the session was opened otherwise, and reads nothing else', async () => {
      server.use(
        signedIn(),
        http.get(`${ADMIN}/session`, () => apiErrorJson(403, 'admin_passkey_required')),
        usage(),
        reports(),
        failedNotifications(),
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
      expect(calls.reports).toBe(0);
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
        reports(),
        failedNotifications(),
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
    it('leads to the service status from the head of the page', async () => {
      openConsole();

      renderAdmin();

      const heading = await screen.findByRole('heading', { level: 1, name: 'Administration' });
      const header = heading.closest('header');
      if (!header) throw new Error('page header not found');
      expect(within(header).getByRole('link', { name: 'État du service' })).toHaveAttribute(
        'href',
        '/statut'
      );
    });

    it('shows five figures with their gap to the period before, and the funnel of a night link', async () => {
      openConsole();

      renderAdmin();

      const figures = await screen.findByRole('list', { name: 'Chiffres de la période' });
      const usageSection = section('Usage');
      expect(
        within(figures)
          .getAllByRole('listitem')
          .map((item) => item.textContent)
      ).toEqual([
        '17Membres actifs',
        '4+2 par rapport à la période précédenteNouveaux membres',
        '6−4 par rapport à la période précédenteSoirées créées',
        '21= par rapport à la période précédenteArrivées en soirée',
        '38+8 par rapport à la période précédenteNotes données',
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

    it('reads the figures again for the period chosen, thirty days at first', async () => {
      const days: (string | null)[] = [];
      openConsole(
        http.get(`${ADMIN}/usage`, ({ request }) => {
          const chosen = new URL(request.url).searchParams.get('days');
          days.push(chosen);
          return apiJson<'AdminUsageResponse'>(
            buildAdminUsage({
              days: Number(chosen),
              members: {
                activeInPeriod: Number(chosen),
                createdInPeriod: 0,
                createdInPreviousPeriod: 0,
              },
            })
          );
        })
      );
      const user = userEvent.setup();

      renderAdmin();
      const period = await screen.findByRole('radiogroup', { name: 'Période' });
      expect(
        within(period)
          .getAllByRole('radio')
          .map((option) => option.textContent)
      ).toEqual(['7\u00a0j', '30\u00a0j', '90\u00a0j']);
      expect(within(period).getByRole('radio', { name: '30\u00a0j' })).toBeChecked();
      await screen.findByText('Membres actifs');
      await user.click(within(period).getByRole('radio', { name: '7\u00a0j' }));

      await waitFor(() =>
        expect(screen.getByText('Membres actifs').closest('li')).toHaveTextContent(
          '7Membres actifs'
        )
      );
      expect(days).toEqual(['30', '7']);
    });

    it('scales each bar to the largest step, which may not be the first', async () => {
      openConsole(
        usage(
          buildAdminUsage({
            funnel: [
              { step: 'opened_by_visitor', source: 'browser', value: 10 },
              { step: 'opened_by_visitor_joinable', source: 'browser', value: 8 },
              { step: 'prompt_register', source: 'browser', value: 4 },
              { step: 'signed_up_from_event', source: 'server', value: 20 },
              { step: 'joined_new_account', source: 'server', value: 5 },
            ],
          })
        )
      );

      renderAdmin();

      const funnel = await screen.findByRole('list', {
        name: 'Lien de soirée ouvert par un visiteur',
      });
      expect(
        within(funnel)
          .getAllByRole('listitem')
          .map((item) =>
            item
              .querySelector<HTMLElement>(`.${progressStyles.fill}`)
              ?.style.getPropertyValue('--progress-value')
          )
      ).toEqual(['50%', '40%', '20%', '100%', '25%']);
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
      expect(camille).toHaveTextContent('Invité, sans adresse');
      expect(camille).toHaveTextContent('Lien de soirée');
      expect(camille).toHaveTextContent('Effacé le 19 mars sans visite');

      expect(screen.getByText('3 sur 52')).toBeInTheDocument();
    });

    it('opens on every account, ten at a time, with a tab and its count for each kind', async () => {
      openConsole();

      renderAdmin();
      await screen.findByText('@lea_m');

      const tabs = within(section('Comptes')).getAllByRole('tab');
      expect(tabs.map((tab) => tab.textContent)).toEqual([
        'Tous52',
        'Membres44',
        'Invités8',
        'Suspendus1',
      ]);
      expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
      expect(calls.accounts[0]?.body).toEqual({
        kind: 'all',
        createdWithin: 'all',
        sort: 'newest',
        limit: 10,
      });
      expect(screen.getByRole('tabpanel', { name: /^Tous/ })).toContainElement(
        screen.getByText('@lea_m')
      );
    });

    it('asks the server again for each kind, order and age chosen', async () => {
      openConsole();
      const user = userEvent.setup();

      renderAdmin();
      await screen.findByText('@lea_m');
      const list = within(section('Comptes'));
      await user.click(list.getByRole('tab', { name: /^Suspendus/ }));
      await waitFor(() => expect(calls.accounts.at(-1)?.body.kind).toBe('suspended'));
      expect(list.getByRole('tab', { name: /^Suspendus/ })).toHaveAttribute(
        'aria-selected',
        'true'
      );

      await user.click(list.getByRole('button', { name: 'Plus récents' }));
      const menu = screen.getByRole('menu', { name: 'Ordre et date de création' });
      expect(
        within(menu)
          .getAllByRole('menuitemradio', { checked: true })
          .map((item) => item.textContent)
      ).toEqual(['Plus récents', 'Tout']);
      await user.click(within(menu).getByRole('menuitemradio', { name: 'Dernière visite' }));
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      await waitFor(() => expect(calls.accounts.at(-1)?.body.sort).toBe('last_seen'));

      await user.click(list.getByRole('button', { name: 'Dernière visite' }));
      await user.click(screen.getByRole('menuitemradio', { name: '7 jours' }));
      expect(list.getByRole('button', { name: 'Dernière visite, 7 jours' })).toHaveFocus();
      await waitFor(() =>
        expect(calls.accounts.at(-1)?.body).toEqual({
          kind: 'suspended',
          createdWithin: '7d',
          sort: 'last_seen',
          limit: 10,
        })
      );
    });

    it('waits for the typing to settle before searching', async () => {
      openConsole();
      const user = userEvent.setup();

      renderAdmin();
      await screen.findByText('@lea_m');
      await user.type(screen.getByRole('searchbox', { name: 'Chercher un compte' }), 'lea');

      await waitFor(() => expect(calls.accounts.at(-1)?.body.q).toBe('lea'));
      expect(calls.accounts.map((call) => call.body.q ?? null)).toEqual([null, 'lea']);
    });

    it('sends the search in a JSON body, never in the address', async () => {
      openConsole();
      const user = userEvent.setup();

      renderAdmin();
      await screen.findByText('@lea_m');
      await user.type(
        screen.getByRole('searchbox', { name: 'Chercher un compte' }),
        'alex.dupont@gmail.com'
      );

      await waitFor(() => expect(calls.accounts.at(-1)?.body.q).toBe('alex.dupont@gmail.com'));
      expect(calls.accounts.every((call) => call.url.search === '')).toBe(true);
      expect(calls.accounts.every((call) => call.contentType === 'application/json')).toBe(true);
    });

    it('caps the search at the length the server accepts', async () => {
      openConsole();

      renderAdmin();

      expect(await screen.findByRole('searchbox', { name: 'Chercher un compte' })).toHaveAttribute(
        'maxlength',
        String(ADMIN_ACCOUNT_SEARCH_MAX_LENGTH)
      );
      expect(ADMIN_ACCOUNT_SEARCH_MAX_LENGTH).toBe(
        Number(/const int MaxLength = (\d+);/.exec(accountSearchSource)?.[1])
      );
    });

    it('says the account was found by its exact address, which stays masked', async () => {
      openConsole(
        accounts((body) =>
          body.q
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
        accounts((body) =>
          body.q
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
        accounts((body) =>
          body.cursor === 'next'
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
    it('shows an intact chain and each entry with its date and detail, the trace on demand', async () => {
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
      const user = userEvent.setup();

      renderAdmin();

      await screen.findByText('Intact');
      const journal = section('Journal');
      const entries = within(journal).getAllByRole('listitem');
      expect(entries).toHaveLength(2);
      expect(entries[0]).toHaveTextContent('15 déc., 9 h 11');
      expect(entries[0]).toHaveTextContent('Accès refusé à la console');
      expect(entries[0]).toHaveTextContent('Session ouverte par mot de passe');
      expect(entries[0]).not.toHaveTextContent('a3ce929d0e0e4736');
      expect(entries[1]).toHaveTextContent('Session ouverte par Google');
      const toggles = within(journal).getAllByRole('button', { name: 'Afficher la trace' });
      expect(toggles).toHaveLength(1);
      expect(toggles[0]).toHaveAttribute('aria-expanded', 'false');
      await user.click(toggles[0]!);
      expect(entries[0]).toHaveTextContent('trace a3ce929d0e0e4736');
      expect(toggles[0]).toHaveAttribute('aria-expanded', 'true');
      await user.click(within(journal).getByRole('button', { name: 'Masquer la trace' }));
      expect(entries[0]).not.toHaveTextContent('a3ce929d0e0e4736');
    });

    it('names the passkey changes and the password reset without a session line, and an action it does not know', async () => {
      openConsole(
        audit(() =>
          buildAdminAuditPage([
            buildAdminAuditEntry({ seq: 5, action: 'admin_password_reset', reason: null }),
            buildAdminAuditEntry({ seq: 4, action: 'admin_passkey_removed', reason: 'pk-2' }),
            buildAdminAuditEntry({ seq: 3, action: 'admin_passkey_added', reason: 'pk-1' }),
            buildAdminAuditEntry({
              seq: 2,
              action: 'account_suspended' as AdminAuditAction,
              reason: null,
            }),
          ])
        )
      );

      renderAdmin();

      await screen.findByText('Intact');
      const entries = within(section('Journal')).getAllByRole('listitem');
      expect(entries[0]).toHaveTextContent(
        'Mot de passe réinitialisé sur le compte administrateur'
      );
      expect(entries[1]).toHaveTextContent('Passkey retirée du compte administrateur');
      expect(entries[2]).toHaveTextContent('Passkey ajoutée au compte administrateur');
      expect(entries[3]).toHaveTextContent('Action inconnue');
      for (const entry of entries) expect(entry).not.toHaveTextContent('Session ouverte');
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
