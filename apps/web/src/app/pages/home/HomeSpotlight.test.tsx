import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { http } from 'msw';
import { apiJson } from '@/mocks/apiJson';
import { TEST_API_V1 } from '@/mocks/handlers';
import { server } from '@/mocks/server';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { buildShowcaseItem } from '@/test-utils/titleItems';
import { buildMovieDetails } from '@/test-utils/movieDetails';
import type { MovieLibraryActions } from '@/features/movies/components/MovieBrowseCard';
import HomeSpotlight from './HomeSpotlight';
import { HomeFeedContext } from './homeFeedContext';
import type { SpotlightRowPlan } from './homeFeedPlan';

const plan: SpotlightRowPlan = {
  kind: 'spotlight',
  key: 'spotlight',
  skip: 0,
  candidates: [
    { provider: 'netflix', query: { section: 'discover', provider: 'netflix', recent: true } },
    {
      provider: 'prime-video',
      query: { section: 'discover', provider: 'prime-video', recent: true },
    },
  ],
};

function serveCatalogs(byProvider: Record<string, string[]>, asked: string[] = []) {
  server.use(
    http.get(`${TEST_API_V1}/movies/showcase`, ({ request }) => {
      const provider = new URL(request.url).searchParams.get('provider') ?? '';
      asked.push(provider);
      return apiJson<'MovieShowcaseListResponse'>({
        section: 'discover',
        theme: null,
        items: (byProvider[provider] ?? []).map((title, index) =>
          buildShowcaseItem({ id: 700 + index, title, year: '2026' })
        ),
        disclaimer: '',
        tmdbAttributionUrl: '',
      });
    }),
    http.get(`${TEST_API_V1}/movies/tmdb/:tmdbId/details`, ({ params }) =>
      apiJson<'MovieDetailsResponse'>(
        buildMovieDetails({
          tmdbId: Number(params.tmdbId),
          title: 'Le Mans',
          overview: 'Une course de vingt-quatre heures.',
          runtimeMinutes: 124,
          voteAverage: 7.2,
          director: 'Jane Doe',
          genres: ['Drame', 'Action', 'Histoire'],
          videos: [{ key: 'trailer-key', name: 'Bande-annonce', type: 'Trailer', language: 'fr' }],
        })
      )
    )
  );
}

function renderSpotlight(openDetails = vi.fn()) {
  const library: MovieLibraryActions = {
    hasHover: false,
    isLoggedIn: true,
    has: () => false,
    toggle: vi.fn(),
    propose: vi.fn(),
  };
  render(
    <AppTestProviders>
      <MemoryRouter>
        <HomeFeedContext.Provider
          value={{ library, openDetails, filters: {}, changeFilters: vi.fn() }}
        >
          <HomeSpotlight plan={plan} />
        </HomeFeedContext.Provider>
      </MemoryRouter>
    </AppTestProviders>
  );
  return { openDetails, library };
}

describe('HomeSpotlight', () => {
  it('puts forward the first recent film of the first platform that has one', async () => {
    serveCatalogs({ netflix: [], 'prime-video': ['Le Mans'] });
    const { openDetails } = renderSpotlight();

    expect(await screen.findByRole('heading', { name: 'Le Mans', level: 2 })).toBeInTheDocument();
    expect(screen.getByText('Récent sur Prime Video')).toBeInTheDocument();
    expect(
      await screen.findByText('2026, 2h04, 3,6/5, Drame, Action, de Jane Doe')
    ).toBeInTheDocument();
    expect(screen.getByText('Une course de vingt-quatre heures.')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Bande-annonce de «\u00a0Le Mans\u00a0»' })
    ).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole('button', { name: 'Voir la fiche de «\u00a0Le Mans\u00a0»' })
    );
    expect(openDetails).toHaveBeenCalledWith(expect.objectContaining({ tmdbId: 700 }));
  });

  it('keeps the room of the picture and the overview until the film details arrive', async () => {
    serveCatalogs({ netflix: ['Le Mans'] });
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.get(`${TEST_API_V1}/movies/tmdb/:tmdbId/details`, async () => {
        await held;
        return apiJson<'MovieDetailsResponse'>(
          buildMovieDetails({
            tmdbId: 700,
            title: 'Le Mans',
            overview: 'Une course de vingt-quatre heures.',
            backdropPath: 'https://image.tmdb.org/t/p/w780/le-mans.jpg',
          })
        );
      })
    );
    renderSpotlight();

    await screen.findByRole('heading', { name: 'Le Mans', level: 2 });
    expect(screen.getByTestId('spotlight-backdrop-room')).toBeInTheDocument();
    expect(screen.getByTestId('spotlight-overview-room')).toBeInTheDocument();

    release();
    expect(await screen.findByText('Une course de vingt-quatre heures.')).toBeInTheDocument();
    expect(screen.queryByTestId('spotlight-backdrop-room')).not.toBeInTheDocument();
    expect(screen.queryByTestId('spotlight-overview-room')).not.toBeInTheDocument();
  });

  it('asks the next platform only once the previous one has no recent film', async () => {
    const asked: string[] = [];
    serveCatalogs({ netflix: ['Le Mans'], 'prime-video': ['Autre'] }, asked);
    renderSpotlight();

    expect(await screen.findByRole('heading', { name: 'Le Mans', level: 2 })).toBeInTheDocument();
    expect(asked).toEqual(['netflix']);
  });

  it('adds the film to the list from the round button', async () => {
    serveCatalogs({ netflix: ['Le Mans'] });
    const { library } = renderSpotlight();

    await userEvent.click(
      await screen.findByRole('button', { name: 'Ajouter «\u00a0Le Mans\u00a0» à ma liste' })
    );
    expect(library.toggle).toHaveBeenCalledWith(expect.objectContaining({ tmdbId: 700 }));
  });

  it('shows nothing when no platform has a recent film', async () => {
    serveCatalogs({});
    renderSpotlight();

    expect(document.querySelector('span[aria-hidden="true"]')).not.toBeNull();
    await waitFor(() => expect(document.querySelector('span[aria-hidden="true"]')).toBeNull());
    expect(screen.queryByRole('heading', { level: 2 })).not.toBeInTheDocument();
  });
});
