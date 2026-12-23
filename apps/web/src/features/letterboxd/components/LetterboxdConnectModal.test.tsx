import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { apiJson } from '@/mocks/apiJson';
import {
  letterboxdConfirmResult,
  letterboxdImport,
  createLetterboxdConfirmHandler,
  createLetterboxdImportsHandler,
  createLetterboxdSkippedSyncHandler,
  createLetterboxdSyncHandlers,
  letterboxdListReport,
  TEST_API_V1,
} from '@/mocks/handlers';
import { buildUserProfile } from '@/test-utils/userProfile';
import LetterboxdConnectModal from './LetterboxdConnectModal';
import buttonStyles from '@/shared/components/Button.module.css';
import modalStyles from '@/shared/components/Modal.module.css';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { server } from '@/mocks/server';

const { track } = vi.hoisted(() => ({ track: vi.fn() }));
vi.mock('@/shared/hooks/useAnalytics', () => ({ useAnalytics: () => ({ track }) }));
vi.mock('@/features/letterboxd/utils/importPolling', () => ({ LETTERBOXD_IMPORT_POLL_MS: 20 }));

function renderModal(onClose: () => void = () => undefined) {
  return render(
    <AppTestProviders>
      <LetterboxdConnectModal open onClose={onClose} />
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
      ratingScale: 'ten',
      letterboxdUsername: null,
    })
  )
);

function patchMeHandler() {
  return http.patch(`${TEST_API_V1}/auth/me`, async ({ request }) => {
    const body = (await request.json()) as { letterboxdUsername?: string | null };
    return apiJson<'UserProfileResponse'>(
      buildUserProfile({
        userId: 'u1',
        displayName: 'Alice',
        emailMasked: 'a***@test.local',
        letterboxdUsername: body.letterboxdUsername ?? null,
      })
    );
  });
}

describe('LetterboxdConnectModal (MSW)', () => {
  beforeEach(() => {
    localStorage.setItem('moviepicker-locale', 'fr');
  });

  it('names the dialog by its title alone, the help staying one tap away', () => {
    server.use(authedUserHandler);

    renderModal();

    const title = screen.getByRole('heading', { level: 2 });
    expect(title).toHaveTextContent(/^Importer depuis Letterboxd$/);
    expect(title).not.toContainElement(screen.getByRole('button', { name: 'Comment ça marche' }));
  });

  it('keeps cancel and connect in a footer below the scrolling form', () => {
    server.use(authedUserHandler);

    renderModal();

    const body = screen.getByLabelText('Pseudo Letterboxd').closest(`.${modalStyles.body}`);
    expect(body).not.toBeNull();

    const cancel = screen.getByRole('button', { name: 'Annuler' });
    const connect = screen.getByRole('button', { name: 'Connecter et importer' });
    expect(body).not.toContainElement(connect);
    const actions = connect.closest(`.${modalStyles.actions}`);
    expect(actions?.parentElement).toHaveClass(modalStyles.footer!);
    expect(actions?.firstElementChild).toBe(cancel);
    expect(actions?.lastElementChild).toBe(connect);
    expect(cancel).not.toHaveClass(buttonStyles.ghost!);
  });

  it('connecte puis affiche le bilan directement quand rien n’est ambigu', async () => {
    const user = userEvent.setup();
    server.use(
      authedUserHandler,
      patchMeHandler(),
      ...createLetterboxdSyncHandlers({
        lists: [
          {
            target: 'watchlist',
            added: 3,
            removed: 0,
            alreadyPresent: 0,
            unmatchedTitles: [],
            pendingChoices: [],
            totalOnLetterboxd: 3,
            totalTruncated: 0,
            partial: false,
            incomplete: false,
            lastSyncAt: null,
            error: null,
          },
          letterboxdListReport('watched', { added: 5 }),
        ],
      })
    );

    renderModal();

    await user.type(screen.getByLabelText('Pseudo Letterboxd'), 'affy657');
    await user.click(screen.getByRole('button', { name: 'Connecter et importer' }));

    const summary = await screen.findByText('À voir : 3 films ajoutés.');
    expect(track).toHaveBeenCalledWith('letterboxd_connected');
    expect(screen.queryByText(/introuvable/)).not.toBeInTheDocument();
    expect(screen.queryByText(/laissé/)).not.toBeInTheDocument();

    const body = summary.closest(`.${modalStyles.body}`);
    expect(body).not.toBeNull();
    const seeList = screen.getByRole('button', { name: 'Voir ma liste' });
    expect(body).not.toContainElement(seeList);
    expect(seeList.closest(`.${modalStyles.actions}`)?.parentElement).toHaveClass(
      modalStyles.footer!
    );
  });

  it('tells the titles not found on TMDB apart from the titles left pending', async () => {
    const user = userEvent.setup();
    server.use(
      authedUserHandler,
      patchMeHandler(),
      ...createLetterboxdSyncHandlers({
        lists: [
          {
            target: 'watchlist',
            added: 2,
            removed: 0,
            alreadyPresent: 0,
            unmatchedTitles: ['Unfindable Movie'],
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
              {
                rowIndex: 2,
                title: 'Spider-Man',
                year: '1977',
                letterboxdSlug: 'spider-man-1977',
                target: 'watchlist',
                rating: null,
                watchedOn: null,
                candidates: [
                  {
                    tmdbId: 1,
                    mediaType: 'movie',
                    title: 'Spider-Man',
                    year: '1977',
                    posterPath: null,
                    voteAverage: 5.1,
                    genreIds: [],
                    runtimeMinutes: null,
                  },
                ],
              },
            ],
            totalOnLetterboxd: 10,
            totalTruncated: 0,
            partial: false,
            incomplete: false,
            lastSyncAt: null,
            error: null,
          },
        ],
      }),
      http.post(`${TEST_API_V1}/letterboxd/confirm`, () =>
        apiJson<'LetterboxdImportConfirmResponse'>(
          letterboxdConfirmResult({ added: 1, alreadyPresent: 0 })
        )
      )
    );

    renderModal();

    await user.type(screen.getByLabelText('Pseudo Letterboxd'), 'affy657');
    await user.click(screen.getByRole('button', { name: 'Connecter et importer' }));

    await user.click(await screen.findByRole('radio', { name: /Sermons de minuit/ }));
    await user.click(screen.getByRole('button', { name: 'Confirmer et suivant' }));

    await screen.findByRole('radio', { name: /Spider-Man/ });
    await user.click(screen.getByRole('button', { name: 'Décider plus tard' }));

    expect(await screen.findByText('1 titre introuvable sur TMDB')).toBeInTheDocument();
    expect(
      screen.getByText('1 titre laissé en attente, à décider à la prochaine synchronisation')
    ).toBeInTheDocument();

    const unmatchedList = screen.getByText('Unfindable Movie').closest('ul');
    expect(unmatchedList).not.toBeNull();
    expect(unmatchedList).not.toHaveTextContent('Spider-Man');

    const undecidedList = screen.getByText('Spider-Man (1977)').closest('ul');
    expect(undecidedList).not.toBeNull();
    expect(undecidedList).not.toHaveTextContent('Unfindable Movie');

    expect(await screen.findByText('À voir : 2 films ajoutés.')).toBeInTheDocument();
    expect(screen.getByText('1 titre confirmé à la main')).toBeInTheDocument();
  });

  async function connect(user: ReturnType<typeof userEvent.setup>) {
    await user.type(screen.getByLabelText('Pseudo Letterboxd'), 'affy657');
    await user.click(screen.getByRole('button', { name: 'Connecter et importer' }));
  }

  it('reports the films vus of an account with nothing to watch', async () => {
    const user = userEvent.setup();
    server.use(
      authedUserHandler,
      patchMeHandler(),
      ...createLetterboxdSyncHandlers({
        lists: [
          letterboxdListReport('watchlist'),
          letterboxdListReport('watched', {
            added: 42,
            unmatchedTitles: ['Court Oublié (1981)'],
          }),
        ],
      })
    );

    renderModal();
    await connect(user);

    expect(await screen.findByText('Films vus : 42 films ajoutés.')).toBeInTheDocument();
    expect(screen.getByText('À voir : 0 films ajoutés.')).toBeInTheDocument();
    expect(screen.getByText('1 titre introuvable sur TMDB')).toBeInTheDocument();
    expect(screen.getByText('Court Oublié (1981)')).toBeInTheDocument();
  });

  it('says what each list brings before connecting', () => {
    server.use(authedUserHandler);

    renderModal();

    expect(screen.getByText('Toute votre watchlist, relue chaque jour.')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Les derniers de votre journal, relus chaque jour. Pour les avoir tous, vous importerez ensuite un fichier.'
      )
    ).toBeInTheDocument();
  });

  it('hands over to the file import when Letterboxd only gave the latest films vus', async () => {
    const user = userEvent.setup();
    server.use(
      authedUserHandler,
      patchMeHandler(),
      ...createLetterboxdSyncHandlers({
        lists: [
          letterboxdListReport('watchlist', { added: 138 }),
          letterboxdListReport('watched', { added: 12, partial: true }),
        ],
      })
    );
    const onClose = vi.fn();
    renderModal(onClose);
    await connect(user);

    expect(
      await screen.findByText('Films vus : 12 films ajoutés, les derniers de votre journal.')
    ).toBeInTheDocument();
    expect(screen.getByText('À voir : 138 films ajoutés.')).toBeInTheDocument();
    expect(
      screen.getByText(/^Letterboxd ne laisse pas lire les autres films vus/)
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Plus tard' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Importer mon fichier' }));

    const dialog = await screen.findByRole('dialog', { name: 'Importer depuis Letterboxd' });
    expect(within(dialog).getByRole('button', { name: 'Choisir le fichier' })).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Annuler' }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('says the watchlist could not be read, and keeps what Films vus brought', async () => {
    const user = userEvent.setup();
    server.use(
      authedUserHandler,
      patchMeHandler(),
      ...createLetterboxdSyncHandlers({
        error: 'letterboxd_watchlist_incomplete',
        lists: [
          letterboxdListReport('watchlist', {
            incomplete: true,
            error: 'letterboxd_watchlist_incomplete',
          }),
          letterboxdListReport('watched', { added: 5 }),
        ],
      })
    );

    renderModal();
    await connect(user);

    expect(
      await screen.findByText(
        /Watchlist Letterboxd inaccessible\. Vérifiez l’orthographe du pseudo/
      )
    ).toBeInTheDocument();
    expect(screen.getByText('Films vus : 5 films ajoutés.')).toBeInTheDocument();
    expect(screen.queryByText(/^À voir :/)).not.toBeInTheDocument();
  });

  it('counts the films vus confirmed by hand with the others', async () => {
    const user = userEvent.setup();
    server.use(
      authedUserHandler,
      patchMeHandler(),
      ...createLetterboxdSyncHandlers({
        lists: [
          letterboxdListReport('watched', {
            pendingChoices: [
              {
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
                    genreIds: [],
                    voteAverage: null,
                    runtimeMinutes: null,
                  },
                ],
              },
            ],
          }),
        ],
      }),
      createLetterboxdConfirmHandler(undefined, { added: 0, watchedAdded: 1 })
    );

    renderModal();
    await connect(user);

    await user.click(await screen.findByRole('radio', { name: /Alien, le huitième passager/ }));
    await user.click(screen.getByRole('button', { name: /Confirmer et terminer/ }));

    expect(await screen.findByText('1 titre confirmé à la main')).toBeInTheDocument();
  });

  it('also asks about the films vus Letterboxd could not match with certainty', async () => {
    const user = userEvent.setup();
    server.use(
      authedUserHandler,
      patchMeHandler(),
      ...createLetterboxdSyncHandlers({
        lists: [
          letterboxdListReport('watched', {
            pendingChoices: [
              {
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
                    genreIds: [],
                    voteAverage: null,
                    runtimeMinutes: null,
                  },
                ],
              },
            ],
          }),
        ],
      })
    );

    renderModal();

    await user.type(screen.getByLabelText('Pseudo Letterboxd'), 'affy657');
    await user.click(screen.getByRole('button', { name: 'Connecter et importer' }));

    expect(
      await screen.findByRole('radio', { name: /Alien, le huitième passager/ })
    ).toBeInTheDocument();
    expect(screen.getByText('Films vus')).toBeInTheDocument();
  });

  it('follows the import, lets the window close, and shows the outcome', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    let served = letterboxdImport({ status: 'running', phase: 'reading' });
    server.use(
      authedUserHandler,
      patchMeHandler(),
      http.post(`${TEST_API_V1}/users/me/letterboxd-import/sync`, () =>
        apiJson<'LetterboxdImportStartResponse'>(
          { skipped: false, import: served },
          { status: 202 }
        )
      ),
      createLetterboxdImportsHandler(() => ({ sync: served }))
    );

    renderModal(onClose);
    await connect(user);

    expect(await screen.findByText('Lecture de votre profil Letterboxd…')).toBeInTheDocument();
    served = letterboxdImport({ status: 'running', done: 206, total: 726 });
    expect(await screen.findByText('Import en cours : 206 sur 726 films')).toBeInTheDocument();
    expect(
      screen.getByText('Vous pouvez fermer cette fenêtre, l’import continue.')
    ).toBeInTheDocument();
    const footer = screen
      .getAllByRole('button', { name: 'Fermer' })
      .find((button) => button.closest(`.${modalStyles.footer}`));
    await user.click(footer!);
    expect(onClose).toHaveBeenCalledOnce();

    served = letterboxdImport({ lists: [letterboxdListReport('watchlist', { added: 86 })] });
    expect(await screen.findByText('À voir : 86 films ajoutés.')).toBeInTheDocument();
  });

  it('comes back to the username when Letterboxd could not be read at all', async () => {
    const user = userEvent.setup();
    server.use(
      authedUserHandler,
      patchMeHandler(),
      ...createLetterboxdSyncHandlers({
        status: 'failed',
        error: 'letterboxd_watchlist_incomplete',
      })
    );

    renderModal();
    await connect(user);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Watchlist Letterboxd inaccessible. Vérifiez l’orthographe du pseudo'
    );
    expect(screen.getByLabelText('Pseudo Letterboxd')).toBeEnabled();
  });

  it('says to come back later when the server skips the sync', async () => {
    const user = userEvent.setup();
    server.use(authedUserHandler, patchMeHandler(), createLetterboxdSkippedSyncHandler());

    renderModal();
    await connect(user);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Une synchronisation vient d’avoir lieu.'
    );
  });
});
