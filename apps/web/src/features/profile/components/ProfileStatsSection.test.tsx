import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import ProfileStatsSection from './ProfileStatsSection';
import type { UserStats } from '@/features/profile/api/userStatsApi';

const EMPTY_STATS: UserStats = {
  eventsCreated: 0,
  eventsJoined: 0,
  moviesProposed: 0,
  votesCast: 0,
  winningProposals: 0,
  proposalsAverageRating: null,
  moviesSeen: 0,
  publicListCount: 0,
  currentStreakWeeks: 0,
  bestStreakWeeks: 0,
  favoriteGenres: [],
  dailyActivity: [],
};

const BUSY_STATS: UserStats = {
  ...EMPTY_STATS,
  eventsCreated: 12,
  eventsJoined: 1,
  moviesProposed: 34,
  winningProposals: 7,
  proposalsAverageRating: 6.86,
  votesCast: 58,
  currentStreakWeeks: 4,
  bestStreakWeeks: 9,
  dailyActivity: [
    { date: '2026-06-01', count: 1 },
    { date: '2026-06-02', count: 1 },
  ],
  favoriteGenres: [{ genreId: 18, count: 20 }],
};

function renderSection(stats: UserStats, isOwnProfile = false) {
  return render(
    <AppTestProviders>
      <MemoryRouter>
        <ProfileStatsSection stats={stats} isOwnProfile={isOwnProfile} />
      </MemoryRouter>
    </AppTestProviders>
  );
}

describe('ProfileStatsSection', () => {
  it('shows the rhythm and the favourite genres under a visible title', async () => {
    renderSection(BUSY_STATS);
    const heading = screen.getByRole('heading', { name: 'Statistiques', level: 2 });
    expect(heading).not.toHaveClass('visually-hidden');
    expect(await screen.findByRole('heading', { name: 'Rythme', level: 3 })).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { name: 'Genres préférés', level: 3 })
    ).toBeInTheDocument();
  });

  it('repeats none of the key figures of the header, nor the rating or the joining date', async () => {
    renderSection(BUSY_STATS);
    await screen.findByRole('heading', { name: 'Genres préférés', level: 3 });
    expect(screen.queryByRole('list', { name: 'Chiffres clés' })).not.toBeInTheDocument();
    expect(screen.queryByText(/note moyenne|depuis|de suite|soirées?$/)).not.toBeInTheDocument();
  });

  it('keeps the rhythm alone when the genres are not there yet', async () => {
    renderSection({ ...BUSY_STATS, moviesProposed: 3 });
    expect(await screen.findByRole('heading', { name: 'Rythme', level: 3 })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Genres préférés' })).not.toBeInTheDocument();
  });

  it('shows nothing to a visitor when there is no chart to draw', () => {
    const { container } = renderSection({ ...BUSY_STATS, dailyActivity: [], moviesProposed: 3 });
    expect(container).toBeEmptyDOMElement();
  });

  it('shows nothing to a visitor while the member has no movie night', () => {
    const { container } = renderSection(EMPTY_STATS);
    expect(container).toBeEmptyDOMElement();
  });

  it('tells the owner what will show up, and how to start', () => {
    renderSection(EMPTY_STATS, true);
    expect(screen.getByRole('heading', { name: 'Statistiques' })).toBeInTheDocument();
    expect(
      screen.getByText(/vos stats apparaîtront après votre première soirée/i)
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Créer une soirée' })).toHaveAttribute('href', '/new');
  });
});
