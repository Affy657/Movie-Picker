import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import type { MovieLibraryActions } from '@/features/movies/components/MovieBrowseCard';
import HomeForYou, { type PersonalRowItem } from './HomeForYou';

const library: MovieLibraryActions = {
  hasHover: false,
  isLoggedIn: true,
  has: () => false,
  toggle: vi.fn(),
  propose: vi.fn(),
};

const dune: PersonalRowItem = {
  tmdbId: 438631,
  mediaType: 'movie',
  title: 'Dune',
  year: '2021',
  posterPath: 'https://image.tmdb.org/t/p/w500/dune.jpg',
};

function renderForYou({
  isPending,
  signedIn = true,
  watchlist = [],
}: {
  isPending: boolean;
  signedIn?: boolean;
  watchlist?: PersonalRowItem[];
}) {
  return render(
    <AppTestProviders>
      <MemoryRouter>
        <HomeForYou
          watchlist={watchlist}
          friends={[]}
          seed={null}
          isPending={isPending}
          signedIn={signedIn}
          eagerCount={0}
          library={library}
          onSelectPersonal={vi.fn()}
          onSelectShowcase={vi.fn()}
        />
      </MemoryRouter>
    </AppTestProviders>
  );
}

describe('HomeForYou', () => {
  afterEach(() => {
    localStorage.clear();
  });

  it('holds the place of Pour vous while the rows load, so the rows below do not move', () => {
    renderForYou({ isPending: true });

    expect(screen.getByRole('heading', { level: 2, name: 'Pour vous' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Chargement de la sélection');
  });

  it('holds no place when the last visit had nothing for you', () => {
    localStorage.setItem('mp.home-for-you', 'none');
    renderForYou({ isPending: true });

    expect(screen.queryByRole('heading', { name: 'Pour vous' })).not.toBeInTheDocument();
  });

  it('remembers that there was nothing for you, for the next visit', () => {
    renderForYou({ isPending: false });

    expect(screen.queryByRole('heading', { name: 'Pour vous' })).not.toBeInTheDocument();
    expect(localStorage.getItem('mp.home-for-you')).toBe('none');
  });

  it('remembers that the row was there', () => {
    localStorage.setItem('mp.home-for-you', 'none');
    renderForYou({ isPending: false, watchlist: [dune] });

    expect(screen.getByRole('heading', { level: 2, name: 'Pour vous' })).toBeInTheDocument();
    expect(localStorage.getItem('mp.home-for-you')).toBe('shown');
  });

  it('remembers nothing for a visitor', () => {
    renderForYou({ isPending: false, signedIn: false });

    expect(localStorage.getItem('mp.home-for-you')).toBeNull();
  });
});
