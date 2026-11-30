import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { groupYearReview } from '@/test-utils/yearReview';
import { fetchGroupYearReview } from './yearReviewApi';
import GroupYearReviewCard from './GroupYearReviewCard';

vi.mock('./yearReviewApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./yearReviewApi')>()),
  fetchGroupYearReview: vi.fn(),
}));

const fetched = vi.mocked(fetchGroupYearReview);

beforeEach(() => {
  fetched.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

function setup(now: string) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(now));
  return render(
    <AppTestProviders>
      <MemoryRouter>
        <GroupYearReviewCard groupId="g1" />
      </MemoryRouter>
    </AppTestProviders>
  );
}

describe('the year review card of a group', () => {
  it('opens the review of the year in December', async () => {
    fetched.mockResolvedValue(groupYearReview());
    setup('2026-12-10T12:00:00Z');

    const link = await screen.findByRole('link', { name: 'Voir le bilan' });

    expect(link).toHaveAttribute('href', '/groupes/g1/bilan/2026');
    expect(screen.getByRole('heading', { name: 'Votre année 2026' })).toBeInTheDocument();
    expect(
      screen.getByText('3 films vus ensemble, et qui a fait gagner le plus de films.')
    ).toBeInTheDocument();
    expect(fetched).toHaveBeenCalledWith('g1', 2026, expect.anything());
  });

  it('stays hidden when the group saw no film that year', async () => {
    fetched.mockResolvedValue(groupYearReview({ filmCount: 0, films: [] }));
    const { container } = setup('2027-01-10T12:00:00Z');

    await vi.waitFor(() => expect(fetched).toHaveBeenCalledWith('g1', 2026, expect.anything()));
    expect(container).toBeEmptyDOMElement();
  });

  it('asks nothing outside December and January', () => {
    const { container } = setup('2026-06-10T12:00:00Z');

    expect(fetched).not.toHaveBeenCalled();
    expect(container).toBeEmptyDOMElement();
  });
});
