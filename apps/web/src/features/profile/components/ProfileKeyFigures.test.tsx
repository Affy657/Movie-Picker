import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import ProfileKeyFigures from './ProfileKeyFigures';

interface Figures {
  nights: number;
  proposed: number;
  winning: number | null;
  streakWeeks: number;
}

const FULL: Figures = {
  nights: 46,
  proposed: 54,
  winning: 9,
  streakWeeks: 28,
};

function renderFigures(overrides: Partial<Figures> = {}) {
  const figures = { ...FULL, ...overrides };
  return render(
    <AppTestProviders>
      <MemoryRouter>
        <ProfileKeyFigures
          {...figures}
          proposalsTo="/u/alice/propositions"
          winningProposalsTo="/u/alice/propositions-gagnantes"
        />
      </MemoryRouter>
    </AppTestProviders>
  );
}

function shownFigures(): string[] {
  const list = screen.getByRole('list', { name: 'Chiffres clés' });
  return within(list)
    .getAllByRole('listitem')
    .map((item) => item.textContent ?? '');
}

describe('ProfileKeyFigures', () => {
  it('shows the four key figures, each a number and its label alone', () => {
    renderFigures();
    expect(shownFigures()).toEqual([
      '46 soirées',
      '54 films proposés',
      '9 films gagnants',
      '28 semaines de suite',
    ]);
  });

  it('leads the proposed and the winning films to their lists, the nights nowhere', () => {
    renderFigures();
    expect(screen.getByRole('link', { name: '54 films proposés' })).toHaveAttribute(
      'href',
      '/u/alice/propositions'
    );
    expect(screen.getByRole('link', { name: '9 films gagnants' })).toHaveAttribute(
      'href',
      '/u/alice/propositions-gagnantes'
    );
    expect(screen.queryByRole('link', { name: /soirées/ })).toBeNull();
  });

  it('agrees each label in the singular', () => {
    renderFigures({ nights: 1, proposed: 1, winning: 1, streakWeeks: 0 });
    expect(shownFigures()).toEqual(['1 soirée', '1 film proposé', '1 film gagnant']);
  });

  it('shows the streak with a flame and nothing about a record', () => {
    renderFigures({ streakWeeks: 3 });
    const streak = screen.getByText('semaines de suite').closest('li');
    expect(streak?.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByText(/record/i)).toBeNull();
  });

  it.each([
    ['a streak shorter than two weeks', { streakWeeks: 1 }, 'semaines'],
    ['winning films kept private', { winning: null }, 'gagnant'],
    ['no winning film yet', { winning: 0 }, 'gagnant'],
    ['no proposed film yet', { proposed: 0 }, 'proposé'],
  ])('leaves out %s', (_case, overrides, hidden) => {
    renderFigures(overrides);
    expect(shownFigures().some((figure) => figure.includes(hidden))).toBe(false);
  });

  it('renders nothing for a member without any figure', () => {
    const { container } = renderFigures({
      nights: 0,
      proposed: 0,
      winning: 0,
      streakWeeks: 0,
    });
    expect(container).toBeEmptyDOMElement();
  });
});
