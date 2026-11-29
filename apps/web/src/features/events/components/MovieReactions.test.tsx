import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  MovieReactionPicker,
  MovieReactionPills,
} from '@/features/events/components/MovieReactions';
import { LocaleProvider, t } from '@/shared/i18n';
import type { MovieReactionSummary } from '@/shared/types/movie';

const reactions: MovieReactionSummary[] = [
  { reaction: 'love', count: 1, pseudos: ['Léa'], mine: false },
  { reaction: 'fire', count: 2, pseudos: ['Hugo', 'Moi'], mine: true },
];

function renderPills(onToggle?: (kind: string) => void, list = reactions) {
  return render(
    <LocaleProvider>
      <MovieReactionPills
        title="Dune"
        reactions={list}
        viewerPseudo="Moi"
        onToggle={onToggle}
        t={t}
      />
    </LocaleProvider>
  );
}

describe('MovieReactionPills', () => {
  it('shows nothing while nobody has reacted', () => {
    const { container } = renderPills(vi.fn(), []);

    expect(container).toBeEmptyDOMElement();
  });

  it('shows each reaction with its count and who reacted, mine pressed', () => {
    renderPills(vi.fn());

    const list = screen.getByRole('list', { name: 'Réactions à Dune' });
    const fire = within(list).getByRole('button', { name: 'Trop envie\u00a0: Hugo et vous' });
    expect(fire).toHaveAttribute('aria-pressed', 'true');
    expect(fire).toHaveTextContent('🔥2');
    expect(within(list).getByRole('button', { name: 'J’adore\u00a0: Léa' })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
  });

  it('adds or takes back my reaction on a tap', async () => {
    const onToggle = vi.fn();
    renderPills(onToggle);

    await userEvent.click(screen.getByRole('button', { name: 'J’adore\u00a0: Léa' }));

    expect(onToggle).toHaveBeenCalledWith('love');
  });

  it('stays readable but frozen when reacting is closed', () => {
    renderPills(undefined);

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Trop envie\u00a0: Hugo et vous' })).toBeInTheDocument();
  });

  it('opens the detail of every reaction on a long press', () => {
    vi.useFakeTimers();
    try {
      const onToggle = vi.fn();
      renderPills(onToggle);
      const pill = screen.getByRole('button', { name: 'J’adore\u00a0: Léa' });

      fireEvent.pointerDown(pill, { pointerType: 'touch' });
      act(() => vi.advanceTimersByTime(500));
      fireEvent.pointerUp(pill, { pointerType: 'touch' });
      fireEvent.click(pill);

      expect(onToggle).not.toHaveBeenCalled();
      const sheet = screen.getByRole('dialog', { name: 'Réactions' });
      expect(within(sheet).getByText('J’adore (1)')).toBeInTheDocument();
      expect(within(sheet).getByText('Hugo et vous')).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('MovieReactionPicker', () => {
  it('opens the six reactions, mine checked, and closes once one is picked', async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    render(
      <LocaleProvider>
        <MovieReactionPicker title="Dune" reactions={reactions} onToggle={onToggle} t={t} />
      </LocaleProvider>
    );

    await user.click(screen.getByRole('button', { name: 'Réagir à Dune' }));
    const palette = screen.getByRole('menu', { name: 'Choisir une réaction' });
    const items = within(palette).getAllByRole('menuitemcheckbox');
    expect(items.map((i) => i.getAttribute('aria-label'))).toEqual([
      'J’adore',
      'Trop envie',
      'Drôle',
      'Flippant',
      'Ennuyeux',
      'Pas sûr',
    ]);
    expect(within(palette).getByRole('menuitemcheckbox', { name: 'Trop envie' })).toHaveAttribute(
      'aria-checked',
      'true'
    );

    await user.click(within(palette).getByRole('menuitemcheckbox', { name: 'Flippant' }));

    expect(onToggle).toHaveBeenCalledWith('scared');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
});
