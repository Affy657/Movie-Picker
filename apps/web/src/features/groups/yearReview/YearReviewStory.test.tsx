import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { groupYearReview } from '@/test-utils/yearReview';
import { renderYearReviewImage } from './yearReviewCanvas';
import GroupYearReviewStory from './GroupYearReviewStory';

vi.mock('./yearReviewCanvas', () => ({ renderYearReviewImage: vi.fn() }));

const rendered = vi.mocked(renderYearReviewImage);

beforeEach(() => {
  rendered.mockReset();
  rendered.mockResolvedValue(new Blob(['jpg'], { type: 'image/jpeg' }));
  vi.stubGlobal('URL', {
    ...URL,
    createObjectURL: vi.fn(() => 'blob:card'),
    revokeObjectURL: vi.fn(),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function setup(onClose = vi.fn()) {
  render(
    <AppTestProviders>
      <GroupYearReviewStory review={groupYearReview()} onClose={onClose} />
    </AppTestProviders>
  );
  return { onClose };
}

describe('the story of a year review', () => {
  it('shows the cover first, described for screen readers', async () => {
    setup();

    const card = await screen.findByRole('img');
    expect(card).toHaveAttribute('src', 'blob:card');
    expect(card).toHaveAccessibleName(
      expect.stringContaining('Jeudis ciné, 2026. 2026. Jeudis ciné')
    );
    expect(screen.getByText('Carte 1 sur 7')).toBeInTheDocument();
  });

  it('moves between the cards with the buttons and the arrow keys', async () => {
    const user = userEvent.setup();
    setup();

    await user.click(screen.getAllByRole('button', { name: 'Carte suivante' })[0]!);
    expect(screen.getByText('Carte 2 sur 7')).toBeInTheDocument();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByText('Carte 3 sur 7')).toBeInTheDocument();
    await user.keyboard('{ArrowLeft}');
    await user.click(screen.getAllByRole('button', { name: 'Carte précédente' })[0]!);
    await user.click(screen.getAllByRole('button', { name: 'Carte précédente' })[0]!);
    expect(screen.getByText('Carte 1 sur 7')).toBeInTheDocument();
  });

  it('stops on the last card', async () => {
    const user = userEvent.setup();
    setup();

    for (let step = 0; step < 9; step += 1) await user.keyboard('{ArrowRight}');

    expect(screen.getByText('Carte 7 sur 7')).toBeInTheDocument();
  });

  it('closes with the close button or the Escape key', async () => {
    const user = userEvent.setup();
    const { onClose } = setup();

    await user.click(screen.getByRole('button', { name: 'Fermer le bilan' }));
    await user.keyboard('{Escape}');

    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('offers to draw the card again when it failed', async () => {
    rendered.mockResolvedValueOnce(null);
    const user = userEvent.setup();
    setup();

    await user.click(await screen.findByRole('button', { name: 'Réessayer' }));

    expect(await screen.findByRole('img')).toBeInTheDocument();
  });
});
