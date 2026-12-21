import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import MovieFacts, { NightMovieFacts } from '@/features/movies/components/MovieFacts';
import { LocaleProvider } from '@/shared/i18n';
import type { RatingScale } from '@/shared/types/theme';

const scale = vi.hoisted(() => ({ value: 'five' as RatingScale }));

vi.mock('@/features/auth/contexts/AuthContext', () => ({
  useRatingScale: () => scale.value,
}));

vi.mock('@/features/movies/hooks/useLetterboxdRating', () => ({
  LETTERBOXD_TO_RATING: 2,
  useLetterboxdRating: () => ({ average: 4.2 }),
}));

const dune = { tmdbId: 438631, year: '2021', runtimeMinutes: 155, voteAverage: 8.1 };

function renderInFrench(node: React.ReactNode) {
  return render(<LocaleProvider>{node}</LocaleProvider>);
}

describe('MovieFacts', () => {
  it('shows the year, the runtime and the TMDB rating in that order', () => {
    const { container } = renderInFrench(<MovieFacts movie={dune} />);

    expect(container.textContent).toBe('20212h354,1/5');
    expect(screen.getByTitle(/note moyenne tmdb/i)).toHaveTextContent('4,1/5');
    expect(screen.getByTitle(/durée du film/i)).toHaveTextContent('2h35');
  });

  it('reads the rating scale of the signed-in account', () => {
    scale.value = 'ten';
    renderInFrench(<MovieFacts movie={dune} />);
    scale.value = 'five';

    expect(screen.getByTitle(/note moyenne tmdb/i)).toHaveTextContent('8,1/10');
  });

  it('shows the Letterboxd rating instead when the night asks for it', () => {
    renderInFrench(<NightMovieFacts movie={dune} letterboxd />);

    expect(screen.getByTitle(/letterboxd/i)).toHaveTextContent('4,2/5');
    expect(screen.queryByTitle(/tmdb/i)).not.toBeInTheDocument();
  });

  it('renders nothing for a movie without any fact', () => {
    const { container } = renderInFrench(<MovieFacts movie={{}} />);

    expect(container).toBeEmptyDOMElement();
  });
});
