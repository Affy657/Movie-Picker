import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { http } from 'msw';
import { apiErrorJson, apiJson } from '@/mocks/apiJson';
import {
  letterboxdImport,
  createLetterboxdConfirmHandler,
  createLetterboxdImportsHandler,
  createLetterboxdSkippedSyncHandler,
  createLetterboxdSyncHandlers,
  letterboxdListReport,
  TEST_API_V1,
} from '@/mocks/handlers';
import { buildUserProfile } from '@/test-utils/userProfile';
import AccountPage from '@/app/pages/account/AccountPage';
import buttonStyles from '@/shared/components/Button.module.css';
import { AppTestProviders, createTestQueryClient } from '@/test-utils/queryWrapper';
import type { components } from '@/shared/api/generated/openapiSchema';
import { server } from '@/mocks/server';

const { track } = vi.hoisted(() => ({ track: vi.fn() }));
vi.mock('@/shared/hooks/useAnalytics', () => ({ useAnalytics: () => ({ track }) }));
vi.mock('@/features/letterboxd/utils/importPolling', () => ({ LETTERBOXD_IMPORT_POLL_MS: 20 }));

function renderAccount(client = createTestQueryClient()) {
  return render(
    <AppTestProviders client={client}>
      <MemoryRouter initialEntries={['/settings/letterboxd']}>
        <Routes>
          <Route path="/settings/*" element={<AccountPage />} />
        </Routes>
      </MemoryRouter>
    </AppTestProviders>
  );
}

function meHandler(
  overrides: {
    letterboxdUsername?: string | null;
    letterboxdLastSyncAt?: string | null;
    letterboxdLastSyncError?: string | null;
    letterboxdPendingReconciliationCount?: number;
    letterboxdSyncWatchlist?: boolean;
    letterboxdSyncWatched?: boolean;
    letterboxdWatchlistCount?: number;
    letterboxdWatchedCount?: number;
  } = {}
) {
  return http.get(`${TEST_API_V1}/auth/me`, () =>
    apiJson<'UserProfileResponse'>(
      buildUserProfile({
        ...(overrides.letterboxdSyncWatchlist === undefined
          ? {}
          : { letterboxdSyncWatchlist: overrides.letterboxdSyncWatchlist }),
        ...(overrides.letterboxdSyncWatched === undefined
          ? {}
          : { letterboxdSyncWatched: overrides.letterboxdSyncWatched }),
        letterboxdWatchlistCount: overrides.letterboxdWatchlistCount ?? 0,
        letterboxdWatchedCount: overrides.letterboxdWatchedCount ?? 0,
        userId: 'u-acc',
        displayName: 'Pat',
        emailMasked: 'p***@test.local',
        uiTheme: 'light',
        accentColor: 'default',
        ratingScale: 'five',
        avatarId: 'alpha',
        handle: 'pat',
        bio: null,
        isProfilePublic: true,
        letterboxdUsername: overrides.letterboxdUsername ?? null,
        letterboxdLastSyncAt:
          overrides.letterboxdLastSyncAt ??
          (overrides.letterboxdUsername ? '2026-08-10T12:00:00Z' : null),
        letterboxdLastSyncError: overrides.letterboxdLastSyncError ?? null,
        letterboxdPendingReconciliationCount: overrides.letterboxdPendingReconciliationCount ?? 0,
      })
    )
  );
}

async function clickSync(user: ReturnType<typeof userEvent.setup>) {
  const syncButton = await screen.findByRole('button', { name: /Synchroniser maintenant/ });
  await waitFor(() => expect(syncButton).toBeEnabled());
  await user.click(syncButton);
}

function choiceOf(
  rowIndex: number,
  title: string
): components['schemas']['LetterboxdImportRowResponse'] {
  return {
    rowIndex,
    title,
    year: '2021',
    letterboxdSlug: null,
    target: 'watchlist',
    rating: null,
    watchedOn: null,
    candidates: [
      {
        tmdbId: rowIndex,
        mediaType: 'movie',
        title,
        year: '2021',
        posterPath: null,
        voteAverage: null,
        genreIds: [],
        runtimeMinutes: null,
      },
    ],
  };
}

function storedImport(lists: ReturnType<typeof letterboxdListReport>[], automatic = true) {
  return createLetterboxdImportsHandler(() => ({ sync: letterboxdImport({ automatic, lists }) }));
}

async function settledQueries() {
  await new Promise((resolve) => setTimeout(resolve, 60));
}

describe('LetterboxdSyncSection (MSW)', () => {
  beforeEach(() => {
    localStorage.setItem('moviepicker-locale', 'fr');
    localStorage.setItem('moviepicker-ui-preference', 'light');
  });

  it('affiche le pseudo en lecture seule, sans champ de saisie', async () => {
    server.use(meHandler({ letterboxdUsername: 'dave_v' }));

    renderAccount();

    expect(await screen.findByText('dave_v')).toBeInTheDocument();
    expect(screen.queryByLabelText('Pseudo Letterboxd')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Modifier' })).toBeInTheDocument();
  });

  it('permet de modifier le pseudo via le crayon puis de valider', async () => {
    const user = userEvent.setup();
    let patched: string | null | undefined;

    server.use(
      meHandler({ letterboxdUsername: 'dave_v' }),
      http.patch(`${TEST_API_V1}/auth/me`, async ({ request }) => {
        const body = (await request.json()) as { letterboxdUsername?: string | null };
        patched = body.letterboxdUsername;
        return apiJson<'UserProfileResponse'>(
          buildUserProfile({
            userId: 'u-acc',
            displayName: 'Pat',
            emailMasked: 'p***@test.local',
            letterboxdUsername: body.letterboxdUsername ?? null,
            letterboxdLastSyncAt: null,
            letterboxdLastSyncError: null,
          })
        );
      })
    );

    renderAccount();

    await user.click(await screen.findByRole('button', { name: 'Modifier' }));

    const input = screen.getByLabelText('Pseudo Letterboxd');
    expect(input).toHaveValue('dave_v');

    await user.clear(input);
    await user.type(input, 'newname');
    await user.click(screen.getByRole('button', { name: 'Enregistrer le pseudo Letterboxd' }));

    await waitFor(() => expect(patched).toBe('newname'));
  });

  it('allows disconnecting the Letterboxd account through the dedicated button', async () => {
    const user = userEvent.setup();
    let patched: string | null | undefined;

    server.use(
      meHandler({ letterboxdUsername: 'dave_v' }),
      http.patch(`${TEST_API_V1}/auth/me`, async ({ request }) => {
        const body = (await request.json()) as { letterboxdUsername?: string | null };
        patched = body.letterboxdUsername;
        return apiJson<'UserProfileResponse'>(
          buildUserProfile({
            userId: 'u-acc',
            displayName: 'Pat',
            emailMasked: 'p***@test.local',
            letterboxdUsername: null,
            letterboxdLastSyncAt: null,
            letterboxdLastSyncError: null,
          })
        );
      })
    );

    renderAccount();

    await user.click(await screen.findByRole('button', { name: 'Déconnecter' }));

    await waitFor(() => expect(patched).toBe(''));
    expect(
      await screen.findByText('Ajoutez votre pseudo pour activer la synchronisation.')
    ).toBeInTheDocument();
    expect(track).toHaveBeenCalledWith('letterboxd_disconnected');
  });

  it('annule la modification du pseudo sans envoyer de PATCH', async () => {
    const user = userEvent.setup();
    let patchCalled = false;

    server.use(
      meHandler({ letterboxdUsername: 'dave_v' }),
      http.patch(`${TEST_API_V1}/auth/me`, () => {
        patchCalled = true;
        return apiJson<'UserProfileResponse'>(buildUserProfile({}));
      })
    );

    renderAccount();

    await user.click(await screen.findByRole('button', { name: 'Modifier' }));
    await user.type(screen.getByLabelText('Pseudo Letterboxd'), 'xyz');
    await user.click(screen.getByRole('button', { name: 'Annuler' }));

    expect(screen.queryByLabelText('Pseudo Letterboxd')).not.toBeInTheDocument();
    expect(screen.getByText('dave_v')).toBeInTheDocument();
    expect(patchCalled).toBe(false);
  });

  it('shows the input field straight away when no username is saved', async () => {
    server.use(meHandler({ letterboxdUsername: null }));

    renderAccount();

    expect(await screen.findByLabelText('Pseudo Letterboxd')).toHaveValue('');
    expect(screen.queryByRole('button', { name: 'Modifier' })).not.toBeInTheDocument();
  });

  it('hands the sync to the server, follows it, then tells what it brought', async () => {
    const user = userEvent.setup();
    const starts: boolean[] = [];
    let served = letterboxdImport({ status: 'running', phase: 'reading' });
    server.use(
      meHandler({ letterboxdUsername: 'affy657' }),
      http.post(`${TEST_API_V1}/users/me/letterboxd-import/sync`, ({ request }) => {
        starts.push(new URL(request.url).searchParams.get('automatic') === 'true');
        return apiJson<'LetterboxdImportStartResponse'>(
          { skipped: false, import: served },
          { status: 202 }
        );
      }),
      createLetterboxdImportsHandler(() => (starts.length === 0 ? {} : { sync: served }))
    );

    renderAccount();
    await clickSync(user);

    expect(await screen.findByText('Lecture de votre profil Letterboxd…')).toBeInTheDocument();
    expect(starts).toEqual([false]);
    expect(screen.getByText('Vous pouvez quitter la page, l’import continue.')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Synchroniser maintenant/ })
    ).not.toBeInTheDocument();

    served = letterboxdImport({ status: 'running', done: 206, total: 726 });
    expect(await screen.findByText('Import en cours : 206 sur 726 films')).toBeInTheDocument();

    served = letterboxdImport({ status: 'waiting', done: 206, total: 726 });
    expect(
      await screen.findByText(
        'Le catalogue de films ne répond pas. L’import reprendra tout seul à 206 sur 726 films.'
      )
    ).toBeInTheDocument();

    served = letterboxdImport({
      done: 726,
      total: 726,
      lists: [
        letterboxdListReport('watchlist', { added: 86, removed: 1 }),
        letterboxdListReport('watched', { added: 612 }),
      ],
    });
    expect(
      await screen.findByText('Import terminé : 698 films ajoutés, 1 retiré.')
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Synchroniser maintenant/ })).toBeEnabled();
  });

  it('finds an import started earlier where it stands', async () => {
    server.use(
      meHandler({ letterboxdUsername: 'affy657' }),
      createLetterboxdImportsHandler(() => ({
        sync: letterboxdImport({ status: 'running', done: 40, total: 726 }),
      }))
    );

    renderAccount();

    expect(await screen.findByText('Import en cours : 40 sur 726 films')).toBeInTheDocument();
  });

  it('keeps the daily sync silent once it is over', async () => {
    server.use(
      meHandler({ letterboxdUsername: 'affy657' }),
      createLetterboxdImportsHandler(() => ({
        sync: letterboxdImport({
          automatic: true,
          lists: [letterboxdListReport('watchlist', { added: 2 })],
        }),
      }))
    );

    renderAccount();

    expect(await screen.findByText(/Une fois par jour au plus/)).toBeInTheDocument();
    await settledQueries();
    expect(screen.queryByText(/Import terminé/)).not.toBeInTheDocument();
  });

  it('says to come back later instead of reporting zero changes when the server skips the sync', async () => {
    const user = userEvent.setup();
    server.use(meHandler({ letterboxdUsername: 'affy657' }), createLetterboxdSkippedSyncHandler());

    renderAccount();
    await clickSync(user);

    expect(
      await screen.findByText(
        'Une synchronisation vient d’avoir lieu. Réessayez dans quelques minutes.'
      )
    ).toBeInTheDocument();
    expect(screen.queryByText(/Import terminé/)).not.toBeInTheDocument();
  });

  it('offers the choices once the sync has found ambiguous matches', async () => {
    const user = userEvent.setup();

    server.use(
      meHandler({ letterboxdUsername: 'affy657' }),
      ...createLetterboxdSyncHandlers({
        lists: [
          {
            target: 'watchlist',
            added: 0,
            removed: 0,
            alreadyPresent: 0,
            unmatchedTitles: [],
            pendingChoices: [
              {
                rowIndex: 1,
                title: 'Midnight Mass',
                year: '2021',
                letterboxdSlug: 'midnight-mass-2021',
                target: 'watchlist',
                rating: null,
                watchedOn: null,
                candidates: [
                  {
                    tmdbId: 97400,
                    mediaType: 'tv',
                    title: 'Sermons de minuit',
                    year: '2021',
                    posterPath: null,
                    voteAverage: 7.5,
                    genreIds: [],
                    runtimeMinutes: null,
                  },
                ],
              },
            ],
            totalOnLetterboxd: 1,
            totalTruncated: 0,
            partial: false,
            incomplete: false,
            lastSyncAt: null,
            error: null,
          },
        ],
      })
    );

    renderAccount();

    const syncButton = await screen.findByRole('button', { name: /Synchroniser maintenant/ });
    await waitFor(() => expect(syncButton).toBeEnabled());
    await user.click(syncButton);

    await user.click(await screen.findByRole('button', { name: 'Choisir pour 1 film ambigu' }));
    expect(
      await screen.findByRole('heading', { name: 'Un titre à confirmer' })
    ).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Sermons de minuit/ })).toBeInTheDocument();
  });

  it('shows a pending reconciliation and opens the choice modal on click', async () => {
    const user = userEvent.setup();

    server.use(
      meHandler({ letterboxdUsername: 'affy657', letterboxdPendingReconciliationCount: 2 }),
      storedImport([
        {
          target: 'watchlist',
          added: 0,
          removed: 0,
          alreadyPresent: 0,
          unmatchedTitles: [],
          pendingChoices: [
            {
              rowIndex: 1,
              title: 'Midnight Mass',
              year: '2021',
              letterboxdSlug: 'midnight-mass-2021',
              target: 'watchlist',
              rating: null,
              watchedOn: null,
              candidates: [
                {
                  tmdbId: 97400,
                  mediaType: 'tv',
                  title: 'Sermons de minuit',
                  year: '2021',
                  posterPath: null,
                  voteAverage: 7.5,
                  genreIds: [],
                  runtimeMinutes: null,
                },
              ],
            },
          ],
          totalOnLetterboxd: 1,
          totalTruncated: 0,
          partial: false,
          incomplete: false,
          lastSyncAt: null,
          error: null,
        },
      ])
    );

    renderAccount();

    const attention = await screen.findByText(
      /2 films n.ont pas pu être identifiés automatiquement\./
    );
    expect(attention.closest('output')).toBeInTheDocument();
    const pendingButton = await screen.findByRole('button', { name: 'Les confirmer' });
    await user.click(pendingButton);

    expect(
      await screen.findByRole('heading', { name: 'Un titre à confirmer' })
    ).toBeInTheDocument();
  });

  it('keeps the films left undecided one tap away after a partial reconciliation', async () => {
    const user = userEvent.setup();
    let pendingChoices = [choiceOf(1, 'Midnight Mass'), choiceOf(2, 'Spider-Man')];
    let confirmed: components['schemas']['LetterboxdImportConfirmRequest'] | null = null;
    server.use(
      meHandler({ letterboxdUsername: 'affy657', letterboxdPendingReconciliationCount: 2 }),
      createLetterboxdImportsHandler(() => ({
        sync: letterboxdImport({ lists: [letterboxdListReport('watchlist', { pendingChoices })] }),
      })),
      createLetterboxdConfirmHandler(
        (body) => {
          confirmed = body;
          pendingChoices = pendingChoices.slice(1);
        },
        { added: 1, pendingReconciliationCount: 1 }
      )
    );

    renderAccount();
    await user.click(await screen.findByRole('button', { name: 'Choisir pour 2 films ambigus' }));
    expect(
      await screen.findByRole('heading', { name: '2 titres à confirmer' })
    ).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /Midnight Mass/ }));
    await user.click(screen.getByRole('button', { name: 'Décider plus tard' }));

    expect(await screen.findByText('1 film ajouté.')).toBeInTheDocument();
    expect(confirmed).toMatchObject({ resolvedRows: [1], remainingUnresolvedCount: 1 });
    expect(
      await screen.findByRole('button', { name: 'Choisir pour 1 film ambigu' })
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Les confirmer' })).not.toBeInTheDocument();
  });

  it('reads Letterboxd again when the films to confirm were never stored', async () => {
    const user = userEvent.setup();
    server.use(
      meHandler({ letterboxdUsername: 'affy657', letterboxdPendingReconciliationCount: 1 }),
      ...createLetterboxdSyncHandlers({
        lists: [
          letterboxdListReport('watchlist', { pendingChoices: [choiceOf(1, 'Midnight Mass')] }),
        ],
      })
    );

    renderAccount();
    await user.click(await screen.findByRole('button', { name: 'Les confirmer' }));

    expect(
      await screen.findByRole('button', { name: 'Choisir pour 1 film ambigu' })
    ).toBeInTheDocument();
  });

  it('lists the films not found on TMDB in a disclosure', async () => {
    const user = userEvent.setup();

    server.use(
      meHandler({ letterboxdUsername: 'affy657' }),
      ...createLetterboxdSyncHandlers({
        lists: [
          {
            target: 'watchlist',
            added: 0,
            removed: 0,
            alreadyPresent: 0,
            unmatchedTitles: ['Film Obscur (1974)'],
            pendingChoices: [],
            totalOnLetterboxd: 1,
            totalTruncated: 0,
            partial: false,
            incomplete: false,
            lastSyncAt: null,
            error: null,
          },
        ],
      })
    );

    renderAccount();

    const syncButton = await screen.findByRole('button', { name: /Synchroniser maintenant/ });
    await waitFor(() => expect(syncButton).toBeEnabled());
    await user.click(syncButton);

    expect(await screen.findByText('Voir le film introuvable sur TMDB')).toBeInTheDocument();
    expect(screen.getByText('Film Obscur (1974)')).toBeInTheDocument();
  });

  it('masque la synchronisation et signale qu’elle est inactive sans pseudo', async () => {
    server.use(meHandler({ letterboxdUsername: null }));

    renderAccount();

    expect(
      await screen.findByText('Ajoutez votre pseudo pour activer la synchronisation.')
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Synchroniser maintenant/ })
    ).not.toBeInTheDocument();
  });

  it('shows the date of the last successful synchronisation', async () => {
    server.use(
      meHandler({
        letterboxdUsername: 'affy657',
        letterboxdLastSyncAt: '2026-08-10T12:00:00Z',
      })
    );

    renderAccount();

    expect(await screen.findByText(/Synchronisé le/)).toBeInTheDocument();
  });

  it('shows the error of the last failed synchronisation', async () => {
    server.use(
      meHandler({
        letterboxdUsername: 'affy657',
        letterboxdLastSyncError: 'letterboxd_watchlist_incomplete',
      })
    );

    renderAccount();

    const alerts = await screen.findAllByRole('alert');
    expect(
      alerts.some((el) => el.textContent?.includes('Watchlist Letterboxd inaccessible.'))
    ).toBe(true);
  });

  it.each([
    ['letterboxd_sync_unavailable', 'ne répond pas pour le moment'],
    ['letterboxd_sync_failed', 'Synchronisation impossible.'],
    ['letterboxd_watched_incomplete', 'Films vus sur Letterboxd inaccessibles.'],
  ])('translates the stored code %s of a failed synchronisation', async (code, expected) => {
    server.use(meHandler({ letterboxdUsername: 'affy657', letterboxdLastSyncError: code }));

    renderAccount();

    const alerts = await screen.findAllByRole('alert');
    expect(alerts.some((el) => el.textContent?.includes(expected))).toBe(true);
  });

  it('shows a stored sync error verbatim when it is not a known code', async () => {
    server.use(
      meHandler({
        letterboxdUsername: 'affy657',
        letterboxdLastSyncError: 'Watchlist Letterboxd de « affy657 » inaccessible.',
      })
    );

    renderAccount();

    const alerts = await screen.findAllByRole('alert');
    expect(
      alerts.some((el) =>
        el.textContent?.includes('Watchlist Letterboxd de « affy657 » inaccessible.')
      )
    ).toBe(true);
  });

  it('shows the server error message when the synchronisation fails', async () => {
    const user = userEvent.setup();

    server.use(
      meHandler({ letterboxdUsername: 'inconnu' }),
      http.post(`${TEST_API_V1}/users/me/letterboxd-import/sync`, () =>
        apiErrorJson(400, 'letterboxd_watchlist_incomplete')
      )
    );

    renderAccount();

    const syncButton = await screen.findByRole('button', { name: /Synchroniser maintenant/ });
    await waitFor(() => expect(syncButton).toBeEnabled());
    await user.click(syncButton);

    expect(await screen.findByText(/inaccessible/)).toBeInTheDocument();
  });

  it('ouvre la bulle d’information sur le fonctionnement de la synchronisation', async () => {
    const user = userEvent.setup();
    server.use(meHandler({ letterboxdUsername: 'affy657' }));

    renderAccount();

    const trigger = await screen.findByRole('button', { name: 'Comment ça marche' });
    expect(
      screen.queryByText(/Votre watchlist Letterboxd publique est recopiée ici/)
    ).not.toBeInTheDocument();

    await user.click(trigger);

    expect(
      screen.getByText(/Votre watchlist Letterboxd publique est recopiée ici/)
    ).toBeInTheDocument();
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
  });

  it.each([
    { imported: false, main: 'Importer mon fichier', other: 'Synchroniser maintenant' },
    { imported: true, main: 'Synchroniser maintenant', other: 'Importer à nouveau' },
  ])('puts $main forward when the file import is $imported', async ({ imported, main, other }) => {
    server.use(
      meHandler({ letterboxdUsername: 'pat_lb' }),
      createLetterboxdImportsHandler(() => ({ watchedFileImported: imported }))
    );
    renderAccount();

    const secondary = await screen.findByRole('button', { name: other });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: main })).toHaveClass(buttonStyles.primary!)
    );
    expect(secondary).not.toHaveClass(buttonStyles.primary!);
  });

  describe('what Letterboxd syncs', () => {
    it('shows the À voir and Films vus switches under the username, on by default, with the Letterboxd counts', async () => {
      server.use(
        meHandler({
          letterboxdUsername: 'affy657',
          letterboxdWatchlistCount: 140,
          letterboxdWatchedCount: 122,
        })
      );

      renderAccount();

      expect(await screen.findByRole('switch', { name: 'À voir' })).toHaveAttribute(
        'aria-checked',
        'true'
      );
      expect(screen.getByRole('switch', { name: 'Films vus' })).toHaveAttribute(
        'aria-checked',
        'true'
      );
      expect(screen.getByText('Toute votre watchlist, 140 titres.')).toBeInTheDocument();
      expect(
        screen.getByText(
          'Les derniers films de votre journal, avec leur date et votre note. 122 films.'
        )
      ).toBeInTheDocument();
    });

    it('counts a single title and a single film in the singular', async () => {
      server.use(
        meHandler({
          letterboxdUsername: 'affy657',
          letterboxdWatchlistCount: 1,
          letterboxdWatchedCount: 1,
        })
      );

      renderAccount();

      expect(await screen.findByText('Toute votre watchlist, 1 titre.')).toBeInTheDocument();
      expect(
        screen.getByText(
          'Les derniers films de votre journal, avec leur date et votre note. 1 film.'
        )
      ).toBeInTheDocument();
    });

    it('reflects the switches saved on the account', async () => {
      server.use(meHandler({ letterboxdUsername: 'affy657', letterboxdSyncWatched: false }));

      renderAccount();

      expect(await screen.findByRole('switch', { name: 'Films vus' })).toHaveAttribute(
        'aria-checked',
        'false'
      );
      expect(screen.getByRole('switch', { name: 'À voir' })).toHaveAttribute(
        'aria-checked',
        'true'
      );
    });

    it('offers no switch before a username is saved', async () => {
      server.use(meHandler({ letterboxdUsername: null }));

      renderAccount();

      await screen.findByLabelText('Pseudo Letterboxd');
      expect(screen.queryByRole('switch', { name: 'À voir' })).not.toBeInTheDocument();
      expect(screen.queryByRole('switch', { name: 'Films vus' })).not.toBeInTheDocument();
    });

    it('turns the Films vus sync off at once and saves it on the account', async () => {
      const user = userEvent.setup();
      let patched: unknown = null;
      server.use(
        meHandler({ letterboxdUsername: 'affy657' }),
        http.patch(`${TEST_API_V1}/auth/me`, async ({ request }) => {
          patched = await request.json();
          await new Promise(() => undefined);
        })
      );

      renderAccount();

      await user.click(await screen.findByRole('switch', { name: 'Films vus' }));

      expect(screen.getByRole('switch', { name: 'Films vus' })).toHaveAttribute(
        'aria-checked',
        'false'
      );
      expect(screen.getByRole('switch', { name: 'À voir' })).toHaveAttribute(
        'aria-checked',
        'true'
      );
      await waitFor(() => expect(patched).toEqual({ letterboxdSyncWatched: false }));
    });

    it('puts the switch back and says so when the setting is not saved', async () => {
      const user = userEvent.setup();
      server.use(
        meHandler({ letterboxdUsername: 'affy657', letterboxdSyncWatchlist: false }),
        http.patch(`${TEST_API_V1}/auth/me`, () => apiErrorJson(500, 'internal_error'))
      );

      renderAccount();

      await user.click(await screen.findByRole('switch', { name: 'À voir' }));

      expect(await screen.findByText('Réglage non enregistré. Réessayez.')).toBeInTheDocument();
      expect(screen.getByRole('switch', { name: 'À voir' })).toHaveAttribute(
        'aria-checked',
        'false'
      );
    });

    it('explains that nothing was read when both syncs are off, without an error', async () => {
      const user = userEvent.setup();
      server.use(
        meHandler({
          letterboxdUsername: 'affy657',
          letterboxdSyncWatchlist: false,
          letterboxdSyncWatched: false,
        }),
        createLetterboxdSkippedSyncHandler()
      );

      renderAccount();
      await clickSync(user);

      expect(
        await screen.findByText(
          'Les deux synchronisations sont coupées : rien n’a été lu sur Letterboxd.'
        )
      ).toBeInTheDocument();
      expect(screen.queryByText(/Une synchronisation vient d’avoir lieu/)).not.toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('adds up the changes of À voir and of Films vus', async () => {
      const user = userEvent.setup();
      server.use(
        meHandler({ letterboxdUsername: 'affy657' }),
        ...createLetterboxdSyncHandlers({
          lists: [
            letterboxdListReport('watchlist', { added: 3, removed: 1 }),
            letterboxdListReport('watched', { added: 12, removed: 2 }),
          ],
        })
      );

      renderAccount();
      await clickSync(user);

      expect(
        await screen.findByText('Import terminé : 15 films ajoutés, 3 retirés.')
      ).toBeInTheDocument();
    });

    it('tells the films the Films vus sync took out of À voir, even with the À voir sync off', async () => {
      const user = userEvent.setup();
      server.use(
        meHandler({ letterboxdUsername: 'affy657', letterboxdSyncWatchlist: false }),
        ...createLetterboxdSyncHandlers({
          lists: [
            letterboxdListReport('watchlist', { removed: 2 }),
            letterboxdListReport('watched', { added: 2 }),
          ],
        })
      );

      renderAccount();
      await clickSync(user);

      expect(
        await screen.findByText('Import terminé : 2 films ajoutés, 2 retirés.')
      ).toBeInTheDocument();
    });

    it('tells apart the watched films Letterboxd no longer serves from a too long watchlist', async () => {
      const user = userEvent.setup();
      server.use(
        meHandler({ letterboxdUsername: 'affy657' }),
        ...createLetterboxdSyncHandlers({
          lists: [
            letterboxdListReport('watchlist', { totalTruncated: 3 }),
            letterboxdListReport('watched', { added: 41, totalTruncated: 693 }),
          ],
        })
      );

      renderAccount();
      await clickSync(user);

      expect(
        await screen.findByText(
          'Films vus : Letterboxd a refusé une partie de vos pages cette fois, 693 films n’ont pas pu être lus. Ils arriveront aux prochaines synchronisations, ou tous d’un coup en important le fichier d’export de Letterboxd.'
        )
      ).toBeInTheDocument();
      expect(
        screen.getByText('3 films non traités : trop de films pour une seule fois.')
      ).toBeInTheDocument();
    });

    it('says which list could not be read, and keeps what the other one brought', async () => {
      const user = userEvent.setup();
      server.use(
        meHandler({ letterboxdUsername: 'affy657' }),
        ...createLetterboxdSyncHandlers({
          error: 'letterboxd_watched_incomplete',
          lists: [
            letterboxdListReport('watchlist', { added: 2 }),
            letterboxdListReport('watched', {
              incomplete: true,
              error: 'letterboxd_watched_incomplete',
            }),
          ],
        })
      );

      renderAccount();
      await clickSync(user);

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent('Films vus sur Letterboxd inaccessibles.');
      expect(screen.getByText('Import terminé : 2 films ajoutés.')).toBeInTheDocument();
    });

    it('lists the films vus not found on TMDB with the others', async () => {
      const user = userEvent.setup();
      server.use(
        meHandler({ letterboxdUsername: 'affy657' }),
        ...createLetterboxdSyncHandlers({
          lists: [
            letterboxdListReport('watchlist', { unmatchedTitles: ['Film Obscur (1974)'] }),
            letterboxdListReport('watched', { unmatchedTitles: ['Court Oublié (1981)'] }),
          ],
        })
      );

      renderAccount();
      await clickSync(user);

      expect(await screen.findByText('Voir les 2 films introuvables sur TMDB')).toBeInTheDocument();
      expect(screen.getByText('Film Obscur (1974)')).toBeInTheDocument();
      expect(screen.getByText('Court Oublié (1981)')).toBeInTheDocument();
    });
  });

  describe('films vus to confirm', () => {
    const WATCHED_CHOICE: components['schemas']['LetterboxdImportRowResponse'] = {
      rowIndex: 5000,
      title: 'Alien',
      year: '1979',
      letterboxdSlug: 'alien',
      target: 'watched',
      rating: 8,
      watchedOn: '2019-10-12',
      candidates: [
        {
          tmdbId: 348,
          mediaType: 'movie',
          title: 'Alien, le huitième passager',
          year: '1979',
          posterPath: null,
          voteAverage: 8.1,
          genreIds: [27, 878],
          runtimeMinutes: 117,
        },
      ],
    };

    it('opens the confirmation with the films vus to confirm, their date and rating', async () => {
      const user = userEvent.setup();
      server.use(
        meHandler({ letterboxdUsername: 'affy657', letterboxdPendingReconciliationCount: 1 }),
        storedImport([letterboxdListReport('watched', { pendingChoices: [WATCHED_CHOICE] })])
      );

      renderAccount();
      await user.click(await screen.findByRole('button', { name: 'Les confirmer' }));

      const dialog = await screen.findByRole('dialog', { name: 'Un titre à confirmer' });
      expect(within(dialog).getByText('Films vus')).toBeInTheDocument();
      expect(within(dialog).getByText('Vu le 12 oct. 2019, noté 4/5')).toBeInTheDocument();
    });

    it('sends the chosen film vu and tells where the confirmed films went', async () => {
      const user = userEvent.setup();
      let confirmed: components['schemas']['LetterboxdImportConfirmRequest'] | null = null;
      server.use(
        meHandler({ letterboxdUsername: 'affy657', letterboxdPendingReconciliationCount: 1 }),
        storedImport([letterboxdListReport('watched', { pendingChoices: [WATCHED_CHOICE] })]),
        createLetterboxdConfirmHandler(
          (body) => {
            confirmed = body;
          },
          { watchedAdded: 1 }
        )
      );

      renderAccount();
      await user.click(await screen.findByRole('button', { name: 'Les confirmer' }));
      await user.click(await screen.findByRole('radio', { name: /Alien, le huitième passager/ }));
      await user.click(screen.getByRole('button', { name: 'Confirmer et terminer' }));

      expect(
        await screen.findByText('0 films ajoutés à « À voir », 1 à « Films vus ».')
      ).toBeInTheDocument();
      expect(confirmed).toMatchObject({
        selections: [],
        watchedSelections: [{ tmdbId: 348, rating: 8, watchedOn: '2019-10-12' }],
        remainingUnresolvedCount: 0,
      });
    });
  });
});
