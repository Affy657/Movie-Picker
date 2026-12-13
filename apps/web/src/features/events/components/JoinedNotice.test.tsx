import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import JoinedNotice from '@/features/events/components/JoinedNotice';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { rememberGuestReturnToken } from '@/shared/utils/guestReturnLink';

function renderNotice(onClose: () => void) {
  return render(
    <AppTestProviders>
      <MemoryRouter>
        <JoinedNotice slug="soiree" onClose={onClose} />
      </MemoryRouter>
    </AppTestProviders>
  );
}

describe('JoinedNotice', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('gives a guest the return link and the account, and stays until closed', () => {
    vi.useFakeTimers();
    rememberGuestReturnToken('tok_1');
    const onClose = vi.fn();
    renderNotice(onClose);

    expect(
      screen.getByText(
        'Gardez ce lien pour retrouver votre place depuis un autre appareil ou navigateur.'
      )
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copier mon lien' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Créer un compte' })).toHaveAttribute(
      'href',
      `/register?returnTo=${encodeURIComponent('/e/soiree')}`
    );
    act(() => vi.advanceTimersByTime(20_000));
    expect(onClose).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('closes by itself for a visitor without a return link', () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    renderNotice(onClose);

    expect(
      screen.getByText('Proposez vos films et votez pour ceux des autres.')
    ).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(8_000));
    expect(onClose).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});
