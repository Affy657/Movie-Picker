import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { apiErrorJson, apiJson, type ApiSchemas } from '@/mocks/apiJson';
import { buildUserProfile } from '@/test-utils/userProfile';
import LetterboxdFileRow from '@/features/letterboxd/components/LetterboxdFileRow';
import { useLetterboxdImports } from '@/features/letterboxd/hooks/useLetterboxdImports';
import { AppTestProviders, createTestQueryClient } from '@/test-utils/queryWrapper';
import {
  createLetterboxdConfirmHandler,
  createLetterboxdImportsHandler,
  letterboxdImport,
  letterboxdListReport,
  TEST_API_V1,
} from '@/mocks/handlers';
import { server } from '@/mocks/server';

vi.mock('@/shared/hooks/useAnalytics', () => ({ useAnalytics: () => ({ track: vi.fn() }) }));
vi.mock('@/features/letterboxd/utils/importPolling', () => ({ LETTERBOXD_IMPORT_POLL_MS: 20 }));

const WATCHED = Array.from({ length: 60 }, (_, index) => ({
  title: `Film ${index + 1}`,
  year: '2001',
  rating: index === 0 ? 8 : null,
  watchedOn: index === 0 ? '2026-01-31' : null,
}));

const TO_WATCH = [{ title: 'Heat', year: '1995', rating: null, watchedOn: null }];

function candidate(tmdbId: number, year: string): ApiSchemas['LetterboxdImportCandidateResponse'] {
  return {
    tmdbId,
    mediaType: 'movie',
    title: 'Film 2',
    year,
    posterPath: null,
    voteAverage: null,
    genreIds: [],
    runtimeMinutes: null,
  };
}

const AMBIGUOUS: ApiSchemas['LetterboxdImportRowResponse'] = {
  rowIndex: 2,
  title: 'Film 2',
  year: '2001',
  letterboxdSlug: '',
  target: 'watched',
  rating: null,
  watchedOn: null,
  candidates: [candidate(11, '2001'), candidate(12, '2002')],
};

function exportImport(started: Partial<ApiSchemas['LetterboxdImportResponse']>) {
  return letterboxdImport({ id: 'export-1', kind: 'export', ...started });
}

function watchedList(pendingChoices: ApiSchemas['LetterboxdImportRowResponse'][]) {
  return letterboxdListReport('watched', {
    added: 59,
    totalOnLetterboxd: 1204,
    pendingChoices,
  });
}

const WATCHLIST_REPORT = letterboxdListReport('watchlist', { added: 1 });

const FINISHED = exportImport({
  done: 61,
  total: 61,
  finishedAt: '2026-12-23T12:00:00Z',
  lists: [watchedList([AMBIGUOUS]), WATCHLIST_REPORT],
});

function FileRow() {
  return <LetterboxdFileRow imports={useLetterboxdImports(true)} expected />;
}

function renderRow() {
  return render(
    <AppTestProviders client={createTestQueryClient()}>
      <FileRow />
    </AppTestProviders>
  );
}

async function chooseExport(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Importer mon fichier' }));
  const dialog = await screen.findByRole('dialog', { name: 'Importer depuis Letterboxd' });
  await user.upload(
    within(dialog).getByLabelText('Choisir le fichier'),
    new File(['PK'], 'letterboxd-pat-2026-11-20.zip', { type: 'application/zip' })
  );
  return dialog;
}

describe('LetterboxdFileRow (MSW)', () => {
  const starts: ApiSchemas['LetterboxdExportStartRequest'][] = [];
  let served: ApiSchemas['LetterboxdImportResponse'] | null = null;
  let imported = false;

  beforeEach(() => {
    localStorage.setItem('moviepicker-locale', 'fr');
    starts.length = 0;
    served = null;
    imported = false;
    server.use(
      http.get(`${TEST_API_V1}/auth/me`, () =>
        apiJson<'UserProfileResponse'>(buildUserProfile({ userId: 'u1', displayName: 'Pat' }))
      ),
      http.post(`${TEST_API_V1}/letterboxd/export/read`, () =>
        apiJson<'LetterboxdExportResponse'>({ watched: WATCHED, watchlist: TO_WATCH })
      ),
      http.post(`${TEST_API_V1}/users/me/letterboxd-import/export`, async ({ request }) => {
        starts.push((await request.json()) as (typeof starts)[number]);
        served = exportImport({ status: 'running', done: 0, total: 61 });
        return apiJson<'LetterboxdImportStartResponse'>(
          { skipped: false, import: served },
          { status: 202 }
        );
      }),
      createLetterboxdImportsHandler(() => ({
        export: served,
        watchedFileImported: imported || served?.status === 'succeeded',
      }))
    );
  });

  it('hands the whole export to the server, follows it, then asks about the ambiguous one', async () => {
    const user = userEvent.setup();
    renderRow();

    const dialog = await chooseExport(user);
    expect(await within(dialog).findByText('60 films')).toBeInTheDocument();
    expect(within(dialog).getByText('1 film')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Importer' }));

    expect(await within(dialog).findByText('Import en cours : 0 sur 61 films')).toBeInTheDocument();
    expect(
      within(dialog).getByText('Vous pouvez fermer cette fenêtre, l’import continue.')
    ).toBeInTheDocument();
    expect(starts).toEqual([{ watched: WATCHED, watchlist: TO_WATCH }]);

    served = FINISHED;
    expect(await within(dialog).findByText('Import terminé : 61 films lus.')).toBeInTheDocument();
    expect(
      within(dialog).getByText('Films vus : 59 films ajoutés, 0 déjà présents.')
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText('À voir : 1 film ajouté, 0 déjà présents.')
    ).toBeInTheDocument();

    const confirmations: unknown[] = [];
    server.use(
      createLetterboxdConfirmHandler(
        (body) => {
          confirmations.push(body);
          served = exportImport({ total: 61, lists: [watchedList([]), WATCHLIST_REPORT] });
        },
        { watchedAdded: 1 }
      )
    );
    await user.click(within(dialog).getByRole('button', { name: /Choisir pour 1 film/ }));
    const choices = await screen.findByRole('dialog', { name: 'Un titre à confirmer' });
    await user.click(within(choices).getAllByRole('radio')[0]!);
    await user.click(within(choices).getByRole('button', { name: 'Confirmer et terminer' }));

    expect(
      await screen.findByText('Films vus : 60 films ajoutés, 0 déjà présents.')
    ).toBeInTheDocument();
    expect(confirmations).toEqual([
      expect.objectContaining({
        fromExport: true,
        remainingUnresolvedCount: 0,
        resolvedRows: [AMBIGUOUS.rowIndex],
      }),
    ]);
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /Choisir pour/ })).not.toBeInTheDocument()
    );
  });

  it('imports only the lists left switched on', async () => {
    const user = userEvent.setup();
    renderRow();

    const dialog = await chooseExport(user);
    await user.click(await within(dialog).findByRole('switch', { name: 'Films vus' }));
    await user.click(within(dialog).getByRole('button', { name: 'Importer' }));

    await waitFor(() => expect(starts).toEqual([{ watched: [], watchlist: TO_WATCH }]));
  });

  it('keeps showing the import on the page once its window is closed', async () => {
    const user = userEvent.setup();
    renderRow();

    const dialog = await chooseExport(user);
    await within(dialog).findByText('60 films');
    await user.click(within(dialog).getByRole('button', { name: 'Importer' }));
    await within(dialog).findByText('Import en cours : 0 sur 61 films');
    await user.click(within(dialog).getAllByRole('button', { name: 'Fermer' }).at(-1)!);

    expect(
      await screen.findByText('Vous pouvez quitter la page, l’import continue.')
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Importer/ })).not.toBeInTheDocument();

    served = FINISHED;
    expect(
      await screen.findByText('Fichier importé le 23 déc. 2026, 1 204 films vus.')
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Importer à nouveau' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Choisir pour 1 film ambigu' }));
    expect(await screen.findByRole('dialog', { name: 'Un titre à confirmer' })).toBeInTheDocument();
  });

  it('tells that Letterboxd only gives the watched films in a file', async () => {
    renderRow();

    expect(screen.getByText('Tous vos films vus')).toBeInTheDocument();
    expect(
      screen.getByText('Letterboxd ne les donne que dans un fichier à télécharger.')
    ).toBeInTheDocument();
  });

  it('knows a file imported before its date was kept', async () => {
    imported = true;
    renderRow();

    expect(await screen.findByRole('button', { name: 'Importer à nouveau' })).toBeInTheDocument();
    expect(screen.queryByText(/^Fichier importé/)).not.toBeInTheDocument();
  });

  it('keeps the plain report for a file imported without its watched films', async () => {
    served = exportImport({ total: 1, lists: [WATCHLIST_REPORT] });
    renderRow();

    expect(await screen.findByText('Import terminé : 1 film ajouté.')).toBeInTheDocument();
    expect(screen.queryByText(/^Fichier importé/)).not.toBeInTheDocument();
  });

  it('says where a broken off import stopped, and lets it run again', async () => {
    served = exportImport({ status: 'failed', done: 40, total: 61 });
    renderRow();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'L’import s’est interrompu à 40 sur 61 films.'
    );
    expect(screen.getByRole('button', { name: 'Importer mon fichier' })).toBeEnabled();
  });

  it('says that an import already runs when the server refuses a second one', async () => {
    const user = userEvent.setup();
    server.use(
      http.post(`${TEST_API_V1}/users/me/letterboxd-import/export`, () =>
        apiErrorJson(409, 'letterboxd_import_running')
      )
    );
    renderRow();

    const dialog = await chooseExport(user);
    await within(dialog).findByText('60 films');
    await user.click(within(dialog).getByRole('button', { name: 'Importer' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Un import est déjà en cours.'
    );
  });

  it('says when the file is not the Letterboxd export, and lets another one be chosen', async () => {
    const user = userEvent.setup();
    server.use(
      http.post(`${TEST_API_V1}/letterboxd/export/read`, () =>
        apiErrorJson(400, 'letterboxd_export_unreadable')
      )
    );
    renderRow();

    const dialog = await chooseExport(user);

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Ce fichier ne vient pas de l’export Letterboxd'
    );
    expect(within(dialog).getByRole('button', { name: 'Choisir le fichier' })).toBeInTheDocument();
  });
});
