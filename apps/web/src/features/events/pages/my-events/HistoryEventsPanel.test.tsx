import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { http } from 'msw';
import { apiJson } from '@/mocks/apiJson';
import { TEST_API_V1 } from '@/mocks/handlers';
import { server } from '@/mocks/server';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { stubMatchMedia } from '@/test-utils/matchMedia';
import type { MyEventSummary } from '@/features/events/types';
import HistoryEventsPanel from './HistoryEventsPanel';
import type { MyEventsActions } from './useMyEventsActions';
import { buildMyEventSummary, buildMyEventWinner } from '@/test-utils/myEventSummary';

function night(id: string, date: string): MyEventSummary {
  return buildMyEventSummary({
    id,
    slug: id,
    title: `Soirée ${id}`,
    date,
    time: '20:00',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    isCreator: true,
    isParticipant: true,
    movieCount: 2,
    participantCount: 2,
    winnerMovies: [buildMyEventWinner({ title: 'Matrix', posterPath: null })],
  });
}

const ACTIONS = {
  deleteError: null,
  handleDeleteEvent: vi.fn(),
  handleReuseEvent: vi.fn(),
  chooseGroupFor: () => undefined,
} as unknown as MyEventsActions;

function renderPanel({
  totalFinished = 12,
  events = [night('a', '2026-08-01'), night('b', '2026-08-12'), night('c', '2026-07-03')],
  hasNextPage = false,
  fetchNextPage = vi.fn(),
}: {
  totalFinished?: number;
  events?: MyEventSummary[];
  hasNextPage?: boolean;
  fetchNextPage?: () => void;
} = {}) {
  return render(
    <AppTestProviders>
      <MemoryRouter>
        <HistoryEventsPanel
          totalFinished={totalFinished}
          events={events}
          query={{
            isLoading: false,
            isError: false,
            error: null,
            refetch: vi.fn(),
            hasNextPage,
            isFetchingNextPage: false,
            fetchNextPage,
          }}
          actions={ACTIONS}
        />
      </MemoryRouter>
    </AppTestProviders>
  );
}

describe('HistoryEventsPanel', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('titles the history with its total and groups the nights by month', () => {
    renderPanel();

    const section = screen.getByRole('region', { name: 'Historique' });
    expect(section).toHaveTextContent('12');
    const august = screen.getByRole('region', { name: /août 2026/i });
    expect(within(august).getByText('2 soirées')).toBeInTheDocument();
    expect(within(august).getAllByRole('article')).toHaveLength(2);
    expect(screen.getByRole('region', { name: /juillet 2026/i })).toHaveTextContent('1 soirée');
  });

  it('links to the films of all my nights next to its title', () => {
    renderPanel();

    const section = screen.getByRole('region', { name: 'Historique' });
    expect(within(section).getByRole('link', { name: 'Films de mes soirées' })).toHaveAttribute(
      'href',
      '/listes/films-des-soirees'
    );
  });

  it('links my review of each year next to its title', async () => {
    server.use(
      http.get(`${TEST_API_V1}/users/me/year-reviews`, () =>
        apiJson<'YearReviewYearsResponse'>({ years: [2026] })
      )
    );
    renderPanel();

    const section = screen.getByRole('region', { name: 'Historique' });
    expect(await within(section).findByRole('link', { name: 'Bilan 2026' })).toHaveAttribute(
      'href',
      '/bilan/2026'
    );
  });

  it('shows no review link before my first year in review', async () => {
    renderPanel();

    await screen.findByRole('link', { name: 'Films de mes soirées' });
    expect(screen.queryByRole('link', { name: /bilan/i })).not.toBeInTheDocument();
  });

  it('shortens the films link to fit beside the title on a phone', () => {
    stubMatchMedia(true);
    renderPanel();

    const link = screen.getByRole('link', { name: 'Films de mes soirées' });
    expect(link).toHaveTextContent(/^Films$/);
  });

  it('nests the night titles under their month heading', () => {
    renderPanel();

    const august = screen.getByRole('region', { name: /août 2026/i });
    expect(within(august).getByRole('heading', { level: 3 })).toHaveTextContent(/août 2026/i);
    expect(
      within(august)
        .getAllByRole('heading', { level: 4 })
        .map((heading) => heading.textContent)
    ).toEqual(['Soirée a', 'Soirée b']);
  });

  it('offers no search, filter nor sort', () => {
    renderPanel();

    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Filtres' })).toBeNull();
    expect(screen.queryByText(/trier/i)).toBeNull();
  });

  it('loads the next page on demand', async () => {
    const fetchNextPage = vi.fn();
    renderPanel({ hasNextPage: true, fetchNextPage });

    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Charger 9 soirées de plus' }));

    expect(fetchNextPage).toHaveBeenCalledOnce();
  });

  it('offers no next page once every night is loaded', () => {
    renderPanel();

    expect(screen.queryByRole('button', { name: /charger/i })).toBeNull();
  });

  it('disappears when no night is finished yet', () => {
    const { container } = renderPanel({ totalFinished: 0, events: [] });

    expect(container).toBeEmptyDOMElement();
  });
});
