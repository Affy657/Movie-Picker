import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import ProfileRhythm from './ProfileRhythm';

const AUTUMN = [
  { date: '2026-08-25', count: 1 },
  { date: '2026-08-31', count: 0 },
  { date: '2026-09-01', count: 1 },
  { date: '2026-09-03', count: 1 },
  { date: '2026-09-08', count: 1 },
  { date: '2026-09-30', count: 0 },
  { date: '2026-10-06', count: 1 },
  { date: '2026-10-21', count: 0 },
];

function renderRhythm(points = AUTUMN) {
  return render(
    <AppTestProviders>
      <ProfileRhythm points={points} />
    </AppTestProviders>
  );
}

describe('ProfileRhythm', () => {
  it('renders nothing without a single movie night', () => {
    const { container } = renderRhythm([{ date: '2026-06-01', count: 0 }]);
    expect(container).toBeEmptyDOMElement();
  });

  it('titles the chart without any note beside it', () => {
    renderRhythm();
    expect(screen.getByRole('heading', { name: 'Rythme', level: 3 })).toBeInTheDocument();
    expect(screen.queryByText(/six derniers mois/)).not.toBeInTheDocument();
  });

  it('writes the count of every month, and names the partial first month and the current one', () => {
    renderRhythm();
    const months = within(screen.getByRole('list', { name: 'Soirées par mois' })).getAllByRole(
      'listitem'
    );
    expect(months).toHaveLength(3);
    expect(within(months[0]!).getByText('fin août : 1 soirée')).toHaveClass('visually-hidden');
    expect(within(months[0]!).getByText('fin août')).toBeInTheDocument();
    expect(within(months[1]!).getByText('septembre : 3 soirées')).toBeInTheDocument();
    expect(within(months[1]!).getByText('3')).toBeInTheDocument();
    expect(within(months[2]!).getByText('octobre : 1 soirée, en cours')).toBeInTheDocument();
  });

  it('shows the months alone, without weekdays nor streak', () => {
    renderRhythm();
    expect(screen.getAllByRole('list')).toHaveLength(1);
    expect(screen.queryByText(/de suite|record/)).not.toBeInTheDocument();
  });
});
