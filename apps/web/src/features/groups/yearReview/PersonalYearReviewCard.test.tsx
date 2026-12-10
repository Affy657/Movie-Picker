import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { personalYearReview } from '@/test-utils/yearReview';
import { fetchPersonalYearReview } from './personalYearReviewApi';
import PersonalYearReviewCard from './PersonalYearReviewCard';

vi.mock('./personalYearReviewApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./personalYearReviewApi')>()),
  fetchPersonalYearReview: vi.fn(),
}));

const fetched = vi.mocked(fetchPersonalYearReview);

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
        <PersonalYearReviewCard />
      </MemoryRouter>
    </AppTestProviders>
  );
}

describe('the year review card of a member', () => {
  it('opens the review of the year in December', async () => {
    fetched.mockResolvedValue(personalYearReview());
    setup('2026-12-10T12:00:00Z');

    const link = await screen.findByRole('link', { name: 'Voir mon bilan' });

    expect(link).toHaveAttribute('href', '/bilan/2026');
    expect(screen.getByRole('heading', { name: 'Mon bilan 2026' })).toBeInTheDocument();
    expect(screen.getByText('2 films vus en soirée.')).toBeInTheDocument();
    expect(fetched).toHaveBeenCalledWith(2026, expect.anything());
  });

  it('stays hidden when the group saw no film that year', async () => {
    fetched.mockResolvedValue(personalYearReview({ filmCount: 0, films: [] }));
    const { container } = setup('2027-01-10T12:00:00Z');

    await vi.waitFor(() => expect(fetched).toHaveBeenCalledWith(2026, expect.anything()));
    expect(container).toBeEmptyDOMElement();
  });

  it('asks nothing outside December and January', () => {
    const { container } = setup('2026-06-10T12:00:00Z');

    expect(fetched).not.toHaveBeenCalled();
    expect(container).toBeEmptyDOMElement();
  });
});
