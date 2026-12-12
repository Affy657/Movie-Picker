import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { setupServer } from 'msw/node';
import { http } from 'msw';
import { apiJson } from '@/mocks/apiJson';
import { buildUserProfile } from '@/test-utils/userProfile';
import { AppTestProviders, createTestQueryClient } from '@/test-utils/queryWrapper';
import { LETTERBOXD_TOP_URL, letterboxdTop, letterboxdTopItem } from '@/test-utils/letterboxdTop';
import {
  authMeGuestHandler,
  createSavedListsHandlers,
  createWatchedHandlers,
  TEST_API_V1,
} from '@/mocks/handlers';
import LetterboxdTopPage from '@/app/pages/LetterboxdTopPage';

const topHandler = http.get(`${TEST_API_V1}/movies/letterboxd-top`, () =>
  apiJson<'LetterboxdTopResponse'>(
    letterboxdTop([
      letterboxdTopItem(1, 12493, { title: 'Entre le ciel et l’enfer' }),
      letterboxdTopItem(2, 346, { title: 'Les Sept Samouraïs' }),
    ])
  )
);

const memberHandler = http.get(`${TEST_API_V1}/auth/me`, () =>
  apiJson<'UserProfileResponse'>(buildUserProfile({ userId: 'u1', displayName: 'Alice' }))
);

function renderPage() {
  return render(
    <AppTestProviders client={createTestQueryClient()}>
      <MemoryRouter initialEntries={['/films/top-500-letterboxd']}>
        <LetterboxdTopPage />
      </MemoryRouter>
    </AppTestProviders>
  );
}

describe('LetterboxdTopPage', () => {
  const server = setupServer();

  beforeAll(() => server.listen({ onUnhandledFrame: 'bypass' }));
  afterEach(() => {
    server.resetHandlers();
    localStorage.clear();
  });
  afterAll(() => server.close());

  it('lists the ranking with each place on its poster, its date and a link to Letterboxd', async () => {
    server.use(authMeGuestHandler, topHandler);
    renderPage();

    const grid = await screen.findByRole('list', {
      name: 'Films de « Top 500 Letterboxd »',
    });
    expect(within(grid).getAllByRole('listitem')).toHaveLength(2);
    expect(
      within(grid)
        .getAllByText(/^#\d+$/)
        .map((rank) => rank.textContent)
    ).toEqual(['#1', '#2']);
    expect(within(grid).getByText('Place 1 du top 500 Letterboxd')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Top 500 Letterboxd' })
    ).toBeInTheDocument();
    expect(screen.getByText('Mis à jour par Letterboxd le 7 déc.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Voir sur Letterboxd/ })).toHaveAttribute(
      'href',
      LETTERBOXD_TOP_URL
    );
  });

  it('says the ranking is on its way before its first complete reading', async () => {
    server.use(
      authMeGuestHandler,
      http.get(`${TEST_API_V1}/movies/letterboxd-top`, () =>
        apiJson<'LetterboxdTopResponse'>(letterboxdTop([], false))
      )
    );
    renderPage();

    expect(await screen.findByText('Classement en cours de récupération')).toBeInTheDocument();
    expect(screen.getByText('Revenez dans quelques heures.')).toBeInTheDocument();
  });

  it('saves the top in Mes listes for a member', async () => {
    let saved: unknown = null;
    server.use(
      memberHandler,
      topHandler,
      http.get(`${TEST_API_V1}/watchlist`, () =>
        apiJson<'WatchlistResponse'>({ items: [], total: 0, hasMore: false })
      ),
      http.post(`${TEST_API_V1}/saved-lists`, async ({ request }) => {
        saved = await request.clone().json();
      }),
      ...createSavedListsHandlers(
        [],
        [
          {
            id: 'top',
            sourceType: 'letterboxdTop',
            sourceId: 'top-500',
            name: 'Top 500 Letterboxd',
          },
        ]
      ),
      ...createWatchedHandlers()
    );
    const user = userEvent.setup();
    renderPage();

    const save = await screen.findByRole('button', { name: 'Enregistrer dans Mes listes' });
    await waitFor(() => expect(save).toBeEnabled());
    await user.click(save);

    expect(await screen.findByRole('button', { name: 'Enregistrée' })).toBeInTheDocument();
    await waitFor(() =>
      expect(saved).toEqual({ sourceType: 'letterboxdTop', sourceId: 'top-500' })
    );
  });
});
