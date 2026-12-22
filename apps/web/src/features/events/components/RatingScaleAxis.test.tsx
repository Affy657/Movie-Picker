import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { LocaleProvider } from '@/shared/i18n';
import RatingScaleAxis from '@/features/events/components/RatingScaleAxis';
import styles from '@/features/events/components/RatingScaleAxis.module.css';
import avatarStyles from '@/shared/components/Avatar.module.css';
import type { ParticipantRating } from '@/features/events/components/RatingNotes';

const row = (pseudo: string, value: number | null, isSelf = false): ParticipantRating => ({
  participantId: pseudo,
  pseudo,
  avatarId: null,
  value,
  isSelf,
});

function renderAxis(rows: ParticipantRating[], scale: 'five' | 'ten' = 'five') {
  return render(
    <LocaleProvider>
      <RatingScaleAxis participants={rows} scale={scale} />
    </LocaleProvider>
  );
}

describe('RatingScaleAxis', () => {
  it('draws nothing while nobody has rated', () => {
    const { container } = renderAxis([row('Léa', null)]);
    expect(container).toBeEmptyDOMElement();
  });

  it('reads every rating and the average to assistive technology, you included', () => {
    renderAxis([row('Adrien', 8, true), row('Théo', 6), row('Inès', null)]);

    expect(
      screen.getByRole('img', {
        name: 'Échelle des notes de 0 à 5\u00a0: Vous 4/5, Théo 3/5. Moyenne 3,5/5.',
      })
    ).toBeInTheDocument();
  });

  it('picks out your own avatar among the others', () => {
    const { container } = renderAxis([row('Adrien', 8, true), row('Théo', 8), row('Inès', 6)]);

    expect(container.querySelectorAll('[data-self]')).toHaveLength(1);
  });

  it('gives a framed face room for its frame so it does not cover its neighbours', () => {
    const framed = { ...row('Léa', 8), avatarFrame: 'flame' as const };
    const { container } = renderAxis([framed, row('Théo', 8)]);

    const faces = container.querySelectorAll('[data-axis-face]');
    expect(faces[0]).toHaveClass(styles.framed!);
    expect(faces[1]).not.toHaveClass(styles.framed!);
    expect(container.querySelector('[role="img"]')).toHaveAttribute('data-framed', 'short');
  });

  it('draws smaller faces on a taller axis when three framed people gave the same rating', () => {
    const framed = (pseudo: string) => ({ ...row(pseudo, 8), avatarFrame: 'flame' as const });
    const { container } = renderAxis([framed('Léa'), framed('Théo'), framed('Inès')]);

    expect(container.querySelector('[role="img"]')).toHaveAttribute('data-framed', 'tall');
    expect(container.querySelectorAll(`.${avatarStyles.xs}[data-palette]`)).toHaveLength(3);
  });

  it('keeps its usual height while nobody wears a frame', () => {
    const { container } = renderAxis([row('Léa', 8), row('Théo', 6)]);

    expect(container.querySelector('[role="img"]')).not.toHaveAttribute('data-framed');
  });

  it('places each person on the scale of the user', () => {
    const { container } = renderAxis([row('Léa', 10), row('Théo', 5)], 'ten');

    const positions = [...container.querySelectorAll<HTMLElement>('[data-axis-mark]')].map((mark) =>
      mark.style.getPropertyValue('--at')
    );

    expect(positions).toEqual(['50%', '100%']);
    expect(screen.getByRole('img').getAttribute('aria-label')).toContain('de 0 à 10');
  });

  it('gathers the people who gave the same rating on one mark, and counts the rest', () => {
    const { container } = renderAxis([
      row('Ana', 8),
      row('Bob', 8),
      row('Cleo', 8),
      row('Dan', 8),
      row('Eve', 8),
    ]);

    expect(container.querySelectorAll('[data-axis-mark]')).toHaveLength(1);
    expect(screen.getByText('+2')).toBeInTheDocument();
  });

  it('turns every rating into a dot beyond six ratings and keeps only your own face', () => {
    const { container } = renderAxis([
      row('Adrien', 8, true),
      row('Ana', 8),
      row('Bob', 9),
      row('Cleo', 9),
      row('Dan', 7),
      row('Eve', 6),
      row('Fred', 10),
    ]);

    expect(container.querySelectorAll('[data-axis-face]')).toHaveLength(1);
    expect(container.querySelector('[data-axis-face]')).toHaveAttribute('data-self');
    expect(container.querySelectorAll('[data-axis-dot]')).toHaveLength(6);
  });

  it('stacks four marks at most on a crowded rating and counts the rest', () => {
    const { container } = renderAxis([
      row('Adrien', 8, true),
      row('Ana', 8),
      row('Bob', 8),
      row('Cleo', 8),
      row('Dan', 8),
      row('Eve', 8),
      row('Fred', 8),
    ]);

    expect(container.querySelectorAll('[data-axis-face]')).toHaveLength(1);
    expect(container.querySelectorAll('[data-axis-dot]')).toHaveLength(3);
    expect(screen.getByText('+3')).toBeInTheDocument();
  });
});
