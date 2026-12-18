import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { http } from 'msw';
import { apiErrorJson, apiJson } from '@/mocks/apiJson';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { TEST_API_V1 } from '@/mocks/handlers';
import { letterboxdTop, letterboxdTopItem } from '@/test-utils/letterboxdTop';
import { HOME_THEME_ORDER, THEME_KEYS } from '@/features/movies/showcaseSections';
import HomeThemeFans from './HomeThemeFans';
import { server } from '@/mocks/server';

function posters(prefix: string, count: number) {
  return Array.from({ length: count }, (_, index) => ({
    title: `${prefix} ${index + 1}`,
    posterPath: `https://image.tmdb.org/t/p/w154/${prefix}-${index}.jpg`,
  }));
}

const readyTopHandler = http.get(`${TEST_API_V1}/movies/letterboxd-top`, () =>
  apiJson<'LetterboxdTopResponse'>(
    letterboxdTop(
      posters('top', 3).map((poster, index) => letterboxdTopItem(index + 1, 100 + index, poster))
    )
  )
);

function renderFans() {
  return render(
    <AppTestProviders>
      <MemoryRouter>
        <HomeThemeFans />
      </MemoryRouter>
    </AppTestProviders>
  );
}

function rail() {
  return screen.getByTestId('movie-preview-rail');
}

describe('HomeThemeFans', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 2, 10, 12));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('fans out three posters per theme, in the home order, each leading to its theme', async () => {
    server.use(
      http.get(`${TEST_API_V1}/movies/showcase/themes`, () =>
        apiJson<'MovieShowcaseThemeListResponse'>({
          items: [
            { theme: 'annees-80', posters: posters('eighties', 3) },
            { theme: 'comedies-francaises', posters: posters('french', 3) },
          ],
        })
      )
    );
    renderFans();

    const section = (
      await screen.findByRole('heading', { name: 'Suggestions thématiques', level: 2 })
    ).closest('section') as HTMLElement;
    expect(within(section).getByText('Une sélection prête à lancer')).toBeInTheDocument();
    await within(section).findByRole('link', { name: 'Comédies françaises' });
    const links = within(rail()).getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual(['Comédies françaises', 'Années 80']);
    expect(links[0]).toHaveAttribute('href', '/films/theme/comedies-francaises');
    expect((links[0] as HTMLElement).querySelectorAll('img')).toHaveLength(3);
  });

  it('leads to the page of all the themes', async () => {
    server.use(
      http.get(`${TEST_API_V1}/movies/showcase/themes`, () =>
        apiJson<'MovieShowcaseThemeListResponse'>({
          items: [{ theme: 'annees-80', posters: posters('eighties', 3) }],
        })
      )
    );
    renderFans();

    const seeAll = await screen.findByRole('link', { name: /Voir les 36 thèmes/ });
    expect(seeAll).toHaveAttribute('href', '/films/themes');
  });

  it('opens on the theme of the season, then the Letterboxd top 500', async () => {
    vi.setSystemTime(new Date(2026, 11, 16, 12));
    server.use(
      http.get(`${TEST_API_V1}/movies/showcase/themes`, () =>
        apiJson<'MovieShowcaseThemeListResponse'>({
          items: THEME_KEYS.map((theme) => ({ theme, posters: posters(theme, 3) })),
        })
      ),
      readyTopHandler
    );
    renderFans();

    await screen.findByRole('link', { name: 'Top 500 Letterboxd' });
    const hrefs = within(rail())
      .getAllByRole('link')
      .map((link) => link.getAttribute('href'));
    expect(hrefs.slice(0, 3)).toEqual([
      '/films/theme/noel',
      '/films/top-500-letterboxd',
      `/films/theme/${HOME_THEME_ORDER[0]}`,
    ]);
    expect(hrefs).toHaveLength(HOME_THEME_ORDER.length + 2);
  });

  it('puts the Letterboxd top 500 first once its ranking is ready', async () => {
    server.use(
      http.get(`${TEST_API_V1}/movies/showcase/themes`, () =>
        apiJson<'MovieShowcaseThemeListResponse'>({
          items: [{ theme: 'twist', posters: posters('twist', 3) }],
        })
      ),
      http.get(`${TEST_API_V1}/movies/letterboxd-top`, ({ request }) => {
        expect(new URL(request.url).searchParams.get('limit')).toBe('3');
        return apiJson<'LetterboxdTopResponse'>(
          letterboxdTop(
            posters('top', 3).map((poster, index) =>
              letterboxdTopItem(index + 1, 100 + index, poster)
            )
          )
        );
      })
    );
    renderFans();

    const top = await screen.findByRole('link', { name: 'Top 500 Letterboxd' });
    const links = within(rail()).getAllByRole('link');
    expect(links[0]).toBe(top);
    expect(top).toHaveAttribute('href', '/films/top-500-letterboxd');
    expect(top.querySelectorAll('img')).toHaveLength(3);
  });

  it('shows the top 500 even when no theme has a poster', async () => {
    server.use(
      http.get(`${TEST_API_V1}/movies/showcase/themes`, () =>
        apiJson<'MovieShowcaseThemeListResponse'>({ items: [] })
      ),
      readyTopHandler
    );
    renderFans();

    expect(await screen.findByRole('link', { name: 'Top 500 Letterboxd' })).toBeInTheDocument();
  });

  it('leaves the Letterboxd top 500 out while its first ranking is being fetched', async () => {
    server.use(
      http.get(`${TEST_API_V1}/movies/showcase/themes`, () =>
        apiJson<'MovieShowcaseThemeListResponse'>({
          items: [{ theme: 'twist', posters: posters('twist', 3) }],
        })
      ),
      http.get(`${TEST_API_V1}/movies/letterboxd-top`, () =>
        apiJson<'LetterboxdTopResponse'>(letterboxdTop([], false))
      )
    );
    renderFans();

    await screen.findByRole('link', { name: 'Films à twist' });
    expect(screen.queryByRole('link', { name: 'Top 500 Letterboxd' })).not.toBeInTheDocument();
  });

  it('leaves out a theme without poster and a theme the home page does not show', async () => {
    server.use(
      http.get(`${TEST_API_V1}/movies/showcase/themes`, () =>
        apiJson<'MovieShowcaseThemeListResponse'>({
          items: [
            { theme: 'twist', posters: [] },
            { theme: 'dystopies', posters: posters('dystopia', 3) },
            { theme: 'westerns', posters: posters('west', 2) },
          ],
        })
      )
    );
    renderFans();

    await screen.findByRole('link', { name: 'Westerns' });
    const links = within(rail()).getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual(['Westerns']);
    expect((links[0] as HTMLElement).querySelectorAll('img')).toHaveLength(2);
  });

  it('shows nothing when no theme has a poster', async () => {
    server.use(
      http.get(`${TEST_API_V1}/movies/showcase/themes`, () =>
        apiJson<'MovieShowcaseThemeListResponse'>({ items: [] })
      )
    );
    renderFans();

    expect(screen.getByRole('heading', { name: 'Suggestions thématiques' })).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByRole('heading', { name: 'Suggestions thématiques' })
      ).not.toBeInTheDocument()
    );
  });

  it('offers a retry when the themes fail to load', async () => {
    server.use(
      http.get(`${TEST_API_V1}/movies/showcase/themes`, () =>
        apiErrorJson(503, 'showcase_unavailable')
      )
    );
    renderFans();

    expect(await screen.findByRole('button', { name: /réessayer/i })).toBeInTheDocument();
  });
});
