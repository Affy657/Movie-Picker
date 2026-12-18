import { describe, it, expect } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { http } from 'msw';
import { apiJson } from '@/mocks/apiJson';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { TEST_API_V1 } from '@/mocks/handlers';
import { letterboxdTop, letterboxdTopItem } from '@/test-utils/letterboxdTop';
import { THEME_KEYS } from '@/features/movies/showcaseSections';
import ShowcaseThemesPage from '@/app/pages/ShowcaseThemesPage';
import { server } from '@/mocks/server';

function posters(prefix: string, count: number) {
  return Array.from({ length: count }, (_, index) => ({
    title: `${prefix} ${index + 1}`,
    posterPath: `https://image.tmdb.org/t/p/w154/${prefix}-${index}.jpg`,
  }));
}

function renderPage() {
  return render(
    <AppTestProviders>
      <MemoryRouter initialEntries={['/films/themes']}>
        <ShowcaseThemesPage />
      </MemoryRouter>
    </AppTestProviders>
  );
}

function familyRows(family: string) {
  return within(screen.getByRole('list', { name: family })).getAllByRole('link');
}

describe('ShowcaseThemesPage', () => {
  it('lists the thirty-six themes by family, each leading to its list', async () => {
    server.use(
      http.get(`${TEST_API_V1}/movies/showcase/themes`, () =>
        apiJson<'MovieShowcaseThemeListResponse'>({
          items: [{ theme: 'noel', posters: posters('xmas', 3) }],
        })
      ),
      http.get(`${TEST_API_V1}/movies/letterboxd-top`, () =>
        apiJson<'LetterboxdTopResponse'>(
          letterboxdTop(
            posters('top', 3).map((poster, index) =>
              letterboxdTopItem(index + 1, 100 + index, poster)
            )
          )
        )
      )
    );
    renderPage();

    expect(
      screen.getByRole('heading', { name: 'Suggestions thématiques', level: 1 })
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Accueil' })).toHaveAttribute('href', '/');
    const families = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(families).toEqual([
      'Saisons et fêtes',
      'Genres',
      'Époques',
      'Histoires',
      'Soirée',
      'Cinéma du monde',
    ]);
    const seasons = familyRows('Saisons et fêtes');
    expect(seasons.map((link) => link.textContent)).toEqual([
      'Films de Noël',
      'Frissons d’automne',
      'Saint-Valentin',
      'Un air de vacances',
    ]);
    expect(seasons[0]).toHaveAttribute('href', '/films/theme/noel');
    await waitFor(() =>
      expect(familyRows('Saisons et fêtes')[0]?.querySelectorAll('img')).toHaveLength(3)
    );
    const evening = familyRows('Soirée');
    expect(evening[0]).toHaveTextContent('Top 500 Letterboxd');
    expect(evening[0]).toHaveAttribute('href', '/films/top-500-letterboxd');
    const total = screen
      .getAllByRole('list')
      .flatMap((list) => within(list).queryAllByRole('link')).length;
    expect(total).toBe(THEME_KEYS.length + 1);
  });

  it('filters the themes by name, accents and case aside', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByRole('searchbox', { name: 'Filtrer les thèmes' }), 'annees');

    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Époques',
    ]);
    expect(familyRows('Époques').map((link) => link.textContent)).toEqual([
      'Années 70',
      'Années 80',
      'Années 90',
      'Années 2000',
      'Années 2010',
    ]);
  });

  it('says so when no theme matches', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByRole('searchbox', { name: 'Filtrer les thèmes' }), 'nawak');

    expect(screen.getByText('Aucun thème ne correspond')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 2 })).not.toBeInTheDocument();
  });
});
