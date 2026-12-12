import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import ProfileGenres from './ProfileGenres';

function renderGenres(genres: { genreId: number; count: number }[], moviesProposed: number) {
  return render(
    <AppTestProviders>
      <ProfileGenres genres={genres} moviesProposed={moviesProposed} />
    </AppTestProviders>
  );
}

const SEVEN_GENRES = [
  { genreId: 18, count: 36 },
  { genreId: 878, count: 23 },
  { genreId: 35, count: 14 },
  { genreId: 9648, count: 13 },
  { genreId: 53, count: 11 },
  { genreId: 12, count: 10 },
  { genreId: 27, count: 4 },
];

describe('ProfileGenres', () => {
  it('renders nothing while no movie is proposed', () => {
    const { container } = renderGenres([], 0);
    expect(container).toBeEmptyDOMElement();
  });

  it('gives each genre its share of the proposed movies, in the order received, without a note', () => {
    renderGenres(
      [
        { genreId: 18, count: 36 },
        { genreId: 878, count: 23 },
        { genreId: 53, count: 0 },
      ],
      61
    );
    const section = screen.getByRole('region', { name: 'Genres préférés' });
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent(/^Drame59\s%$/);
    expect(rows[1]).toHaveTextContent(/^Science-fiction38\s%$/);
    expect(section).toHaveTextContent(/^Genres préférésDrame59\s%Science-fiction38\s%$/);
  });

  it('keeps the five first genres only', () => {
    renderGenres(SEVEN_GENRES, 54);
    expect(screen.getAllByRole('listitem')).toHaveLength(5);
    expect(screen.queryByText('Aventure')).not.toBeInTheDocument();
  });

  it('renders nothing before five proposed movies', () => {
    const { container } = renderGenres(
      [
        { genreId: 18, count: 2 },
        { genreId: 35, count: 2 },
      ],
      3
    );
    expect(container).toBeEmptyDOMElement();
  });
});
